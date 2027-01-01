"""
Dynamic study mode — «المذاكرة الذكية الديناميكية».

  POST   /api/tutor/lectures                 upload a lecture PDF (or reuse it)
  GET    /api/tutor/lectures                 the student's lectures + progress
  GET    /api/tutor/lectures/{id}            full session: lecture, state, messages, timer
  POST   /api/tutor/lectures/{id}/step       one tutor step {action, payload, version}
  GET    /api/tutor/lectures/{id}/visual     one lesson part's picture (photo looked up in the background)
  GET    /api/tutor/lectures/{id}/tools      one lesson part's teaching tools (written in the background)
  GET    /api/tutor/lectures/{id}/mistakes   the mistakes notebook (questions missed on the first try)
  GET    /api/tutor/lectures/{id}/job        progress of a lecture being prepared in the background
  PUT    /api/tutor/lectures/{id}/focus      save the study timer
  PUT    /api/tutor/lectures/{id}/course     link the lecture to one of the student's courses
  POST   /api/tutor/lectures/{id}/reset      start the lecture over (keeps the analysis)
  DELETE /api/tutor/lectures/{id}

The normal chat (/api/chat) is untouched and shares no state with this mode.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from common.log_text import one_line
from auth.dependencies import get_current_user
import db.firestore as dbmod
from schemas.tutor import CourseLink, FocusState, StepRequest, course_key
from services.exams import next_by_course
from services.quota import COST_TUTOR_INGEST, CreditLedger
from services.tutor import analytics, engine, mastery, prepare, store, tools
from services.tutor.ingest import ESTIMATE_VERSION, IngestError, build_lecture, file_hash, lecture_id_for, refresh_estimates

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tutor", tags=["Tutor"])

MAX_PDF_BYTES = 10 * 1024 * 1024

_INGEST_MESSAGES = {
    "broken": "الملف تالف أو محمي بكلمة مرور، فما قدرت أفتحه. جرّب نسخة أخرى من المحاضرة.",
    "too many pages": "المحاضرة أطول من 120 صفحة. قسّمها إلى ملفين وارفع كل جزء لوحده.",
    "empty": "الملف لا يحتوي صفحات.",
    "unreadable": "ما لقيت في الملف محتوى دراسياً أقدر أقرأه (ولا حتى بتحليل الصور). تأكد أنه ملف المحاضرة.",
}


def _now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def _id_ok(lid: str) -> str:
    if not (lid.startswith("L") and 8 <= len(lid) <= 40 and lid[1:].isalnum()):
        raise HTTPException(status_code=404, detail="المحاضرة غير موجودة.")
    return lid


def _load(db, uid: str, lid: str) -> dict:
    lecture = store.get_lecture(db, uid, _id_ok(lid))
    if not lecture:
        raise HTTPException(status_code=404, detail="المحاضرة غير موجودة. ربما حُذفت من جهاز آخر.")
    return lecture


def _fresh_estimates(db, uid: str, lecture: dict) -> dict:
    """Lectures analysed before the code-based time estimate get it once (no model call)."""
    if lecture.get("estVersion") == ESTIMATE_VERSION:
        return lecture
    try:
        pages = store.load_pages(db, lecture["fileHash"], int(lecture.get("pageCount") or 0))
        if refresh_estimates(lecture, pages):
            store.touch_lecture(db, uid, lecture["id"], {"topics": lecture["topics"], "estMinutes": lecture["estMinutes"], "estVersion": ESTIMATE_VERSION})
            store.cache_ref(db, lecture["fileHash"]).set({"topics": lecture["topics"], "estMinutes": lecture["estMinutes"], "estVersion": ESTIMATE_VERSION}, merge=True)
    except Exception as exc:  # an estimate must never block opening a lecture
        logger.warning("[tutor] estimate refresh skipped for %s: %s", lecture.get("id"), exc)
    return lecture


def _ctx(db, uid: str, lecture: dict, progress: dict, ledger: CreditLedger | None = None) -> engine.Ctx:
    ledger = ledger or CreditLedger(uid)
    return engine.Ctx(db=db, uid=uid, lecture=lecture, progress=progress, now=_now(), charge=ledger.charge)


def _focus_view(focus: dict | None) -> dict:
    return {**(focus or {"mode": "idle"}), "serverNow": _now().isoformat()}


def _session(db, uid: str, lecture: dict, progress: dict) -> dict:
    ctx = _ctx(db, uid, lecture, progress)
    msgs = store.load_messages(db, uid, lecture["id"])
    out = engine.snapshot(ctx, msgs)
    out["focus"] = _focus_view(store.load_focus(db, uid, lecture["id"]))
    return out


async def _apply(db, uid: str, lecture: dict, progress: dict, action: str, payload: dict, expected: int) -> tuple[engine.Ctx, list[dict]]:
    """Run one tutor step and save it. If anything fails before the save
    succeeds, the student gets nothing — so every credit charged during this
    request is refunded (once), and the saved progress is untouched."""
    ledger = CreditLedger(uid)
    ctx = _ctx(db, uid, lecture, progress, ledger)
    try:
        try:
            await engine.run_action(ctx, action, payload)
        except engine.TutorError as exc:
            raise HTTPException(status_code=exc.status, detail=str(exc)) from exc
        await asyncio.to_thread(ctx.flush)
        try:
            await asyncio.to_thread(store.commit, db, uid, lecture["id"], ctx.progress, expected, ctx.messages)
        except store.Conflict as exc:
            raise HTTPException(status_code=409, detail="تقدّمت الجلسة من نافذة أو جهاز آخر — حدّثنا الصفحة لتكمل من آخر نقطة.") from exc
    except BaseException:
        if ledger.total:
            back = ledger.refund_all()
            logger.info("[tutor] step '%s' failed for user=%s — refunded %d credit(s)", one_line(action), one_line(uid), back)
        raise
    await asyncio.to_thread(store.touch_lecture, db, uid, lecture["id"], {"updatedAt": ctx.iso})
    await asyncio.to_thread(analytics.apply_events, db, lecture.get("fileHash", ""), lecture.get("title", ""), ctx.events)
    return ctx, ctx.messages


@router.post("/lectures")
async def upload_lecture(
    file: UploadFile = File(...),
    background: bool = Form(False),
    course: str = Form("", max_length=80),
    user_id: str = Depends(get_current_user),
):
    """Upload a lecture. A file already prepared (by this student or anyone)
    opens at once. A new one, with `background=true`, answers 202 {job} right
    away and is prepared in the background (GET /lectures/{id}/job for
    progress); without it, the request waits for the preparation (older pages).
    `course` is the code of the course the lecture belongs to, if known."""
    data = await file.read(MAX_PDF_BYTES + 1)
    if not data.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="يجب رفع ملف PDF صالح.")
    if len(data) > MAX_PDF_BYTES:
        raise HTTPException(status_code=400, detail=f"حجم الملف أكبر من {MAX_PDF_BYTES // (1024 * 1024)} ميجابايت.")
    db = dbmod.get_db()
    digest = await asyncio.to_thread(file_hash, data)
    lid = lecture_id_for(digest)
    now = _now().isoformat()
    course_code = course_key(course)
    lecture = store.get_lecture(db, user_id, lid)
    if lecture:
        lecture = _fresh_estimates(db, user_id, lecture)
        if store.get_job(db, user_id, lid):
            store.delete_job(db, user_id, lid)  # a preparation that ended without tidying up
        if course_code and lecture.get("courseCode") != course_code:
            lecture["courseCode"] = course_code
            store.touch_lecture(db, user_id, lid, {"courseCode": course_code})
    reused = "mine" if lecture else None
    if not lecture:
        if len(store.list_lectures(db, user_id)) >= store.MAX_LECTURES:
            raise HTTPException(status_code=400, detail=f"عندك {store.MAX_LECTURES} محاضرة محفوظة. احذف محاضرة قديمة لتضيف جديدة.")
        cached = store.get_cached_lecture(db, digest)
        if cached:
            reused = "shared"
            lecture = {**cached, "id": lid}
        elif background:
            job = await prepare.start(db, user_id, lid, data, file.filename or "lecture.pdf", course=course_code)
            if job["status"] == "failed":
                raise HTTPException(status_code=400, detail=job.get("error") or prepare.INGEST_MESSAGES["unreadable"])
            if job["status"] != "ready":
                return JSONResponse(status_code=202, content={"job": job})
            lecture = store.get_lecture(db, user_id, lid)  # prepared inline (background work off)
        else:
            ledger = CreditLedger(user_id)
            ledger.charge(COST_TUTOR_INGEST)
            try:
                try:
                    lecture, pages = await build_lecture(data, file.filename or "lecture.pdf")
                except IngestError as exc:
                    raise HTTPException(status_code=400, detail=_INGEST_MESSAGES.get(str(exc), _INGEST_MESSAGES["unreadable"])) from exc
                store.save_cache(db, lecture, pages)
            except BaseException:
                ledger.refund_all()  # nothing usable came out of this upload
                raise
        lecture["fileName"] = (file.filename or "lecture.pdf")[:200]
        lecture["createdAt"] = now
        lecture["updatedAt"] = now
        if course_code:
            lecture["courseCode"] = course_code
        store.save_lecture(db, user_id, lecture)

    progress = store.load_progress(db, user_id, lid)
    if progress is None:
        progress = engine.new_progress(lecture, _now())
        await _apply(db, user_id, lecture, progress, "begin", {}, 0)
        progress = store.load_progress(db, user_id, lid) or progress
    out = await asyncio.to_thread(_session, db, user_id, lecture, progress)
    out["reused"] = reused
    return out


@router.get("/lectures")
def my_lectures(user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    today = (_now() + dt.timedelta(hours=3)).date().isoformat()
    out = []
    exams = next_by_course(db.collection("users").document(user_id), dt.date.fromisoformat(today))
    for lec in store.list_lectures(db, user_id):
        prog = store.load_progress(db, user_id, lec["id"]) or {}
        due = mastery.due_reviews(prog.get("topics") or {}, today, exams.get(course_key(lec.get("courseCode"))))
        tids = [t["id"] for t in lec.get("topics") or []]
        summary = mastery.lecture_summary(tids, prog.get("topics") or {}, today)
        out.append({
            "id": lec["id"],
            "title": lec.get("title"),
            "fileName": lec.get("fileName"),
            "fileHash": lec.get("fileHash"),
            "pageCount": lec.get("pageCount"),
            "courseCode": lec.get("courseCode") or None,
            "topics": len(tids),
            "estMinutes": lec.get("estMinutes"),
            "phase": prog.get("phase") or "overview",
            "counts": summary["counts"],
            "reviewDue": len(due),
            "dueTopics": [
                {"id": t["id"], "title": t["title"]}
                for t in lec.get("topics") or []
                if t["id"] in due
            ],
            "finalScore": ((prog.get("final") or {}).get("result") or {}).get("score"),
            "updatedAt": lec.get("updatedAt"),
        })
    preparing = [prepare.public_job(j, user_id) for j in store.list_jobs(db, user_id) if j.get("id")]
    return {"lectures": out, "preparing": preparing}


@router.get("/lectures/{lid}/job")
def get_job(lid: str, user_id: str = Depends(get_current_user)):
    """Progress of a lecture being prepared. `ready` once the lecture exists;
    `stalled` means the work was lost (server restart): send the file again."""
    db = dbmod.get_db()
    lid = _id_ok(lid)
    job = store.get_job(db, user_id, lid)
    if store.get_lecture(db, user_id, lid):
        if job:  # saved, but the server stopped before tidying up
            store.delete_job(db, user_id, lid)
        return {"job": {"id": lid, "status": "ready", "stalled": False}}
    if job:
        return {"job": prepare.public_job(job, user_id)}
    raise HTTPException(status_code=404, detail="ما لقيت محاضرة قيد التجهيز بهذا الرقم.")


@router.get("/lectures/{lid}")
async def get_session(lid: str, user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    lecture = await asyncio.to_thread(lambda: _fresh_estimates(db, user_id, _load(db, user_id, lid)))
    progress = await asyncio.to_thread(store.load_progress, db, user_id, lecture["id"])
    if progress is None:
        progress = engine.new_progress(lecture, _now())
        await _apply(db, user_id, lecture, progress, "begin", {}, 0)
        progress = store.load_progress(db, user_id, lecture["id"]) or progress
    return await asyncio.to_thread(_session, db, user_id, lecture, progress)


@router.post("/lectures/{lid}/step")
async def step(lid: str, body: StepRequest, user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    lecture = await asyncio.to_thread(_load, db, user_id, lid)
    progress = await asyncio.to_thread(store.load_progress, db, user_id, lecture["id"]) or engine.new_progress(lecture, _now())
    current = int(progress.get("version") or 0)
    if body.version != current:
        raise HTTPException(status_code=409, detail="تقدّمت الجلسة من نافذة أو جهاز آخر — حدّثنا الصفحة لتكمل من آخر نقطة.")
    ctx, messages = await _apply(db, user_id, lecture, progress, body.action, body.payload, current)
    return {"state": engine.public_state(ctx), "messages": messages}


@router.get("/lectures/{lid}/visual")
async def get_visual(lid: str, topic: str, segment: int, user_id: str = Depends(get_current_user)):
    """The picture of one lesson part — polled by the screen while a photo is
    still being looked up in the background. Costs no credits."""
    db = dbmod.get_db()
    lecture = _load(db, user_id, lid)
    ctx = _ctx(db, user_id, lecture, {})
    return {"visual": engine.visual_of(ctx, topic[:40], segment)}


@router.get("/lectures/{lid}/tools")
async def get_tools(lid: str, topic: str, segment: int, user_id: str = Depends(get_current_user)):
    """One lesson part's teaching tools (services/tutor/tools.py). A lesson
    without any gets them written in the background: `pending`, ask again."""
    db = dbmod.get_db()
    lecture = _load(db, user_id, lid)
    return tools.tools_of(_ctx(db, user_id, lecture, {}), topic[:40], segment)


@router.get("/lectures/{lid}/mistakes")
def get_mistakes(lid: str, user_id: str = Depends(get_current_user)):
    """The student's mistakes notebook for this lecture: every question missed
    on the first try, open ones first, with the right answer. No credits."""
    db = dbmod.get_db()
    lecture = _load(db, user_id, _id_ok(lid))
    progress = store.load_progress(db, user_id, lecture["id"]) or {}
    ctx = _ctx(db, user_id, lecture, progress)
    items = engine.mistakes(ctx)
    return {"mistakes": items, "open": sum(1 for m in items if not m["fixed"])}


@router.put("/lectures/{lid}/focus")
def save_focus(lid: str, body: FocusState, user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    lecture = _load(db, user_id, lid)
    data = body.model_dump()
    for key in ("startedAt", "pausedAt"):
        if data[key]:
            try:
                dt.datetime.fromisoformat(data[key].replace("Z", "+00:00"))
            except ValueError as exc:
                raise HTTPException(status_code=422, detail="وقت المؤقت غير صحيح.") from exc
    data["updatedAt"] = _now().isoformat()
    store.save_focus(db, user_id, lecture["id"], data)
    return {"focus": _focus_view(data)}


@router.put("/lectures/{lid}/course")
def set_course(lid: str, body: CourseLink, user_id: str = Depends(get_current_user)):
    """Link a lecture to a course, move it, or unlink it (empty code). Leaves
    `updatedAt` alone: tidying up is not studying."""
    db = dbmod.get_db()
    lecture = _load(db, user_id, lid)
    code = course_key(body.course) or None
    store.touch_lecture(db, user_id, lecture["id"], {"courseCode": code})
    return {"courseCode": code}


@router.post("/lectures/{lid}/reset")
async def reset(lid: str, user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    lecture = _load(db, user_id, lid)
    store.reset_progress(db, user_id, lecture["id"])
    progress = engine.new_progress(lecture, _now())
    await _apply(db, user_id, lecture, progress, "begin", {}, 0)
    return _session(db, user_id, lecture, store.load_progress(db, user_id, lecture["id"]) or progress)


@router.delete("/lectures/{lid}")
def delete(lid: str, user_id: str = Depends(get_current_user)):
    db = dbmod.get_db()
    if store.get_job(db, user_id, _id_ok(lid)):  # a preparation the student dismisses
        store.delete_job(db, user_id, lid)
        if not store.get_lecture(db, user_id, lid):
            return {"success": True}
    lecture = _load(db, user_id, lid)
    store.delete_lecture(db, user_id, lecture["id"])
    return {"success": True}
