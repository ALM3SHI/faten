"""
================================================================
Reports from browsers: JavaScript errors and CSP violations
================================================================
Without these, a page that breaks for a student is invisible to us. The
browser sends a small report; the server keeps one counter document per
distinct problem, so a crash seen ten thousand times is still one document:

  client_errors/{fingerprint}  {kind, message, source, line, path, count, firstSeen, lastSeen}
  csp_reports/{fingerprint}    {directive, blocked, document, count, firstSeen, lastSeen}

Both collections are server-only (firestore.rules default deny) and are read
by the admin dashboard. No uid, IP, email, query string or request body is
kept; messages are truncated and numbers in them masked, so the same bug
from different students lands in the same counter.
================================================================
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import time
from collections import deque
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit

from db.firestore import get_db

logger = logging.getLogger("faten.client")

MAX_BODY_BYTES = 16 * 1024
KINDS = ("error", "unhandledrejection", "react")

# Per client IP and for the whole server, per minute. A broken page in a loop
# or a flood of fake reports must not turn into a flood of Firestore writes.
PER_IP_PER_MINUTE = 20
GLOBAL_PER_MINUTE = 300

_NUM_RE = re.compile(r"\d{2,}")


class RateLimiter:
    def __init__(self, per_key: int, total: int, window: float = 60.0) -> None:
        self.per_key, self.total, self.window = per_key, total, window
        self._hits: dict[str, deque] = {}
        self._all: deque = deque()

    def allow(self, key: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        cutoff = now - self.window
        while self._all and self._all[0] < cutoff:
            self._all.popleft()
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] < cutoff:
            hits.popleft()
        if len(self._all) >= self.total or len(hits) >= self.per_key:
            return False
        hits.append(now)
        self._all.append(now)
        if len(self._hits) > 5000:  # forget idle clients
            for k in [k for k, v in self._hits.items() if not v]:
                del self._hits[k]
        return True

    def reset(self) -> None:
        self._hits.clear()
        self._all.clear()


limiter = RateLimiter(PER_IP_PER_MINUTE, GLOBAL_PER_MINUTE)


def _text(value: Any, limit: int) -> str:
    # Cut before the regex runs: a browser can send a string of any length.
    return re.sub(r"\s+", " ", str(value or "")[: limit * 2]).strip()[:limit]


def _mask_emails(text: str) -> str:
    """Token check rather than an email regex (no backtracking on hostile input)."""
    return " ".join("[email]" if "@" in t and "." in t.rsplit("@", 1)[-1] else t
                    for t in text.split(" "))


def _scrub(text: str) -> str:
    return _NUM_RE.sub("#", _mask_emails(text))


def _log(value: Any) -> str:
    """Browser-supplied text for a log line: no line breaks, so one report is one line."""
    return str(value).replace("\r", " ").replace("\n", " ")


def _path(url: Any) -> str:
    """Path of a URL only — never its query string or fragment."""
    raw = _text(url, 500)
    if not raw:
        return ""
    parts = urlsplit(raw)
    if parts.scheme in ("http", "https"):
        return _text(parts.path or "/", 200)
    if parts.scheme:  # data:, blob:, chrome-extension:, …
        return parts.scheme
    return _text(raw.split("?")[0].split("#")[0], 200)


def _host(url: Any) -> str:
    raw = _text(url, 500)
    parts = urlsplit(raw)
    if parts.netloc:
        return _text(f"{parts.scheme}://{parts.netloc}", 200)
    return _text(raw, 60)  # 'inline', 'eval', 'data', …


def parse_body(raw: bytes) -> Any:
    if len(raw) > MAX_BODY_BYTES:
        return None
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return None


def _fingerprint(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode()).hexdigest()[:24]


def _bump(collection: str, fid: str, fields: dict[str, Any]) -> None:
    """One counter per distinct problem (count is approximate under races)."""
    ref = get_db().collection(collection).document(fid)
    now = datetime.now(timezone.utc).isoformat()
    old = ref.get().to_dict() or {}
    ref.set({**fields, "count": int(old.get("count") or 0) + 1,
             "firstSeen": old.get("firstSeen") or now, "lastSeen": now})


def record_client_error(payload: Any) -> bool:
    if not isinstance(payload, dict):
        return False
    kind = payload.get("kind") if payload.get("kind") in KINDS else "error"
    message = _scrub(_text(payload.get("message"), 300))
    if not message:
        return False
    source = _path(payload.get("source"))
    try:
        line = max(0, int(payload.get("line") or 0))
    except (TypeError, ValueError):
        line = 0
    stack = _scrub(_text(payload.get("stack"), 1500))
    page = _path(payload.get("path"))
    fid = _fingerprint(kind, message, source, str(line))
    _bump("client_errors", fid, {"kind": kind, "message": message, "source": source, "line": line,
                                 "stack": stack, "path": page, "release": _text(payload.get("release"), 40)})
    logger.warning("[client] %s on %s: %s (%s:%s) fp=%s",
                   _log(kind), _log(page), _log(message), _log(source), line, fid)
    _to_sentry(f"[browser] {message}", {"kind": kind, "path": page, "source": source, "line": line})
    return True


def _csp_items(body: Any) -> list[dict[str, Any]]:
    """Both formats: report-uri {"csp-report": {...}} and the Reporting API
    [{"type": "csp-violation", "body": {...}}]."""
    if isinstance(body, dict) and isinstance(body.get("csp-report"), dict):
        r = body["csp-report"]
        return [{"directive": r.get("effective-directive") or r.get("violated-directive"),
                 "blocked": r.get("blocked-uri"), "document": r.get("document-uri"),
                 "source": r.get("source-file"), "line": r.get("line-number")}]
    out = []
    for item in body if isinstance(body, list) else []:
        if isinstance(item, dict) and item.get("type") == "csp-violation" and isinstance(item.get("body"), dict):
            r = item["body"]
            out.append({"directive": r.get("effectiveDirective"), "blocked": r.get("blockedURL"),
                        "document": r.get("documentURL"), "source": r.get("sourceFile"),
                        "line": r.get("lineNumber")})
    return out[:10]


def record_csp_report(body: Any) -> int:
    n = 0
    for r in _csp_items(body):
        directive = _text(r.get("directive"), 60).split(" ")[0]
        if not directive:
            continue
        blocked = _host(r.get("blocked"))
        # Browser extensions inject scripts on many pages: not our bug.
        if blocked.startswith(("chrome-extension", "moz-extension", "safari-extension", "safari-web-extension")):
            continue
        document = _path(r.get("document"))
        fid = _fingerprint(directive, blocked)
        _bump("csp_reports", fid, {"directive": directive, "blocked": blocked, "document": document,
                                   "source": _path(r.get("source"))})
        logger.info("[csp] %s blocked %s on %s fp=%s", _log(directive), _log(blocked), _log(document), fid)
        n += 1
    return n


def top(db, collection: str, limit: int = 20) -> list[dict[str, Any]]:
    rows = [{"id": s.id, **(s.to_dict() or {})} for s in db.collection(collection).stream()]
    rows.sort(key=lambda r: (str(r.get("lastSeen") or ""), int(r.get("count") or 0)), reverse=True)
    return rows[:limit]


def _to_sentry(message: str, extra: dict[str, Any]) -> None:
    try:
        import sentry_sdk  # type: ignore[import-not-found]
    except ImportError:
        return
    if sentry_sdk.get_client().is_active():
        with sentry_sdk.new_scope() as scope:
            for k, v in extra.items():
                scope.set_extra(k, v)
            sentry_sdk.capture_message(message, level="error")
