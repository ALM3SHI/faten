"""
================================================================
Verified courses — the server's own copy of what a student took
================================================================
The academic record the site works with (users/{uid}/academic_record)
is parsed in the browser and written from it, so the student can edit
it. Course reviews must not rest on it alone.

Here the student uploads their transcript PDF once; the server reads it
itself and keeps only:

  users/{uid}/verified_record/main   {codes, idHash, fileHash, verifiedAt}
                                     server-only (firestore.rules)
  record_owners/{idHash}             {uid} — one student ID verifies one
                                     account; server-only (default deny)

The file and its text are never stored and never sent to the AI. The
student ID is kept only as a salted hash, so it cannot be read back.
================================================================
"""

from __future__ import annotations

import hashlib
import io
import logging
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException

from common.log_text import one_line
from db.firestore import get_db

logger = logging.getLogger(__name__)

MAX_PDF_BYTES = 5 * 1024 * 1024
MAX_PAGES = 20

# Same shape the browser parser accepts (frontend/src/lib/transcript-parser.ts).
_CODE_RE = re.compile(r"(?<![A-Z0-9])([A-Z]{2,4}\d{3,4}T?)(?![A-Z0-9])")
_ID_RE = re.compile(r"(?:Student\s*ID|الرقم\s*الجامعي)\s*[:\s]*(\d{9,10})", re.IGNORECASE)
_ID_SALT = "faten-record-owner-v1:"

NOT_A_PDF = "الملف ليس PDF صالحاً. ارفع سجلك الأكاديمي كما نزّلته من بوابة الجامعة."
NO_COURSES = "ما لقينا أي رمز مادة في الملف. تأكد أنه سجلك الأكاديمي (نصي وليس صورة ممسوحة)."
TOO_LARGE = f"حجم الملف أكبر من {MAX_PDF_BYTES // (1024 * 1024)} ميجابايت."
ID_TAKEN = "هذا السجل الأكاديمي موثّق مسبقاً بحساب آخر في فطن. سجّل دخولك بذلك الحساب، أو احذفه أولاً."


def normalize(code: str) -> str:
    return re.sub(r"[\s\-_]", "", str(code or "").upper())


def _read_text(data: bytes) -> str:
    import pdfplumber

    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            return "\n".join((p.extract_text() or "") for p in pdf.pages[:MAX_PAGES])
    except Exception as exc:  # malformed / encrypted PDF
        logger.info("[verify] unreadable PDF: %s", type(exc).__name__)
        raise HTTPException(status_code=400, detail=NOT_A_PDF) from exc


def extract(data: bytes) -> dict[str, Any]:
    """Course codes and the student ID found in a transcript PDF."""
    if not data or not data.lstrip().startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail=NOT_A_PDF)
    if len(data) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail=TOO_LARGE)
    text = _read_text(data)
    codes = sorted({m.group(1) for m in _CODE_RE.finditer(text.upper())})
    if not codes:
        raise HTTPException(status_code=400, detail=NO_COURSES)
    m = _ID_RE.search(text)
    return {"codes": codes, "student_id": m.group(1) if m else None}


def _id_hash(student_id: str) -> str:
    return hashlib.sha256((_ID_SALT + student_id).encode()).hexdigest()


def _ref(db, uid: str):
    return db.collection("users").document(uid).collection("verified_record").document("main")


def verify(uid: str, data: bytes) -> dict[str, Any]:
    found = extract(data)
    db = get_db()
    id_hash = _id_hash(found["student_id"]) if found["student_id"] else None
    if id_hash:
        owner_ref = db.collection("record_owners").document(id_hash)
        owner = (owner_ref.get().to_dict() or {}).get("uid")
        if owner and owner != uid:
            raise HTTPException(status_code=409, detail=ID_TAKEN)
    old_hash = (_ref(db, uid).get().to_dict() or {}).get("idHash")
    if old_hash and old_hash != id_hash:
        db.collection("record_owners").document(old_hash).delete()
    if id_hash:
        db.collection("record_owners").document(id_hash).set({"uid": uid})
    now = datetime.now(timezone.utc).isoformat()
    _ref(db, uid).set({
        "codes": found["codes"],
        "idHash": id_hash,
        "fileHash": hashlib.sha256(data).hexdigest(),
        "verifiedAt": now,
    })
    logger.info("[verify] uid=%s codes=%d id=%s", one_line(uid), len(found["codes"]), bool(id_hash))
    return status(uid)


def verified_codes(uid: str) -> set[str]:
    return set((_ref(get_db(), uid).get().to_dict() or {}).get("codes") or [])


def status(uid: str) -> dict[str, Any]:
    doc = _ref(get_db(), uid).get().to_dict() or {}
    return {"verified": bool(doc.get("codes")), "count": len(doc.get("codes") or []),
            "verifiedAt": doc.get("verifiedAt")}


def forget(uid: str) -> None:
    """Release the student-ID binding (account deletion). Call before users/{uid} is removed."""
    db = get_db()
    id_hash = (_ref(db, uid).get().to_dict() or {}).get("idHash")
    if id_hash:
        owner_ref = db.collection("record_owners").document(id_hash)
        if (owner_ref.get().to_dict() or {}).get("uid") == uid:
            owner_ref.delete()
