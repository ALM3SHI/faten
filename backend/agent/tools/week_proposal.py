"""
A study week the agent *proposes*. Nothing here writes: replacing a student's
week is theirs to do, by pressing «اعتمدها» on the card the chat shows
(frontend: components/chat/result-card.tsx).

The model says what to study; where it goes is worked out here with the same
placement the plan page uses, so a session never lands on a lecture or on
another session.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import date

from pydantic import ValidationError

from agent.tools._common import coerce_task_dict, to_int
from agent.tools.context import ToolContext
from schemas.plan_ai import (
    GeneratePlanRequest,
    PlanCourseInput,
    PlanPreferencesInput,
    PlanScheduleSlotInput,
    PlanTask,
    StudyPlan,
)
from services.exams import days_until, load_exams, upcoming, when_label
from services.plan_ai import _free_windows_by_day
from services.plan_task_placement import (
    AI_SESSION_MIN,
    recompute_daily_summaries,
    repair_ai_task_placements,
    sanitize_ai_plan_tasks,
)
from services.workspace import load_workspace_sync

logger = logging.getLogger(__name__)

MAX_SESSIONS = 14
#: Python's Monday=0 to the Arabic day names of the timetable.
_WEEKDAYS = ["الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]


def _courses(workspace: dict) -> list[PlanCourseInput]:
    out: dict[str, PlanCourseInput] = {}
    for c in (workspace.get("transcript") or {}).get("currentCourses") or []:
        code = str(c.get("code") or "").strip() if isinstance(c, dict) else ""
        if code and code not in out:
            hours = max(0, min(12, to_int(c.get("creditHours"), 3)))
            out[code] = PlanCourseInput(code=code, name=c.get("nameAr") or c.get("name") or c.get("nameEn") or code, creditHours=hours)
    for s in (workspace.get("schedule") or {}).get("schedule") or []:
        code = str(s.get("course_code") or s.get("course_name") or "").strip()  # typed by hand: a name is enough
        if code and code not in out:
            out[code] = PlanCourseInput(code=code, name=s.get("course_name") or code)
    return list(out.values())


def _slots(workspace: dict) -> list[PlanScheduleSlotInput]:
    out = []
    for s in (workspace.get("schedule") or {}).get("schedule") or []:
        if s.get("day") and s.get("start_time") and s.get("end_time"):
            out.append(PlanScheduleSlotInput(day=str(s["day"]), start_time=str(s["start_time"]), end_time=str(s["end_time"]), course_code=s.get("course_code")))
    return out


def _preferences(workspace: dict) -> PlanPreferencesInput:
    saved = (workspace.get("profile") or {}).get("preferences") or {}
    known = {k: saved[k] for k in PlanPreferencesInput.model_fields if saved.get(k) is not None}
    try:
        return PlanPreferencesInput(**known)
    except ValidationError as err:
        # one bad value must not cost the student the rest, the rest day among them
        bad = {e["loc"][0] for e in err.errors()}
        return PlanPreferencesInput(**{k: v for k, v in known.items() if k not in bad})


def _match(subject: str, courses: list[PlanCourseInput]) -> PlanCourseInput | None:
    s = subject.strip().lower()
    if not s:
        return None
    return next((c for c in courses if s == c.code.lower()), None) or next(
        (c for c in courses if s in c.name.lower() or c.name.lower() in s), None
    )


def _raw_list(raw) -> list:
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (TypeError, ValueError):
            return []
    return raw if isinstance(raw, list) else []


def _asked(raw, courses: list[PlanCourseInput]) -> list[PlanTask]:
    """The model's own sessions, for courses the student really has."""
    out: list[PlanTask] = []
    for i, item in enumerate(_raw_list(raw)):
        t = coerce_task_dict(item, i)
        course = _match(str((t or {}).get("subject") or ""), courses) or _match(str((t or {}).get("title") or ""), courses)
        if not t or not course:
            continue
        try:
            day = _WEEKDAYS[date.fromisoformat(str(t.get("date"))[:10]).weekday()]
        except (TypeError, ValueError):
            day = ""
        priority = t.get("priority") if t.get("priority") in ("high", "medium", "low") else "medium"
        out.append(PlanTask(
            title=str(t.get("title") or f"مراجعة {course.name}"), courseCode=course.code, courseName=course.name,
            durationMinutes=max(15, min(240, to_int(t.get("duration"), 60))), suggestedDay=day, suggestedTime="", priority=priority,
            reason=str(t.get("notes") or "").strip()[:160],
        ))
    return out


def _default(courses: list[PlanCourseInput]) -> list[PlanTask]:
    """Two sessions for a full course, one for a light one."""
    out = []
    for n in range(2):
        for c in courses:
            if n == 0 or c.creditHours >= 3:
                out.append(PlanTask(title=f"مراجعة {c.name}", courseCode=c.code, courseName=c.name, durationMinutes=60, suggestedDay="", suggestedTime="", priority="medium", reason=""))
    return out


def _with_exams(tasks: list[PlanTask], exams: list[dict]) -> list[PlanTask]:
    """A course with an exam near goes first, and says so."""
    near: dict[str, int] = {}
    for e in exams:
        days = days_until(e)
        if e.get("course_code") and 0 <= days <= 14:
            near.setdefault(str(e["course_code"]).upper(), days)
    out = []
    for t in tasks:
        days = near.get(t.courseCode.upper())
        if days is not None:
            t = t.model_copy(update={"priority": "high", "reason": f"اختبارها {when_label(days)}."})
        elif not t.reason:
            t = t.model_copy(update={"reason": "في وقت فاضي من جدولك."})
        out.append(t)
    return sorted(out, key=lambda t: {"high": 0, "medium": 1, "low": 2}[t.priority])


def _clear(tasks: list[PlanTask], slots: list[PlanScheduleSlotInput]) -> list[PlanTask]:
    """Only what stands on nothing: the placement keeps a session it could not fit."""
    def minutes(v: str) -> int:
        h, m = v.split(":")
        return int(h) * 60 + int(m)

    taken = [(s.day, minutes(s.start_time), minutes(s.end_time)) for s in slots]
    out = []
    for t in tasks:
        if not t.suggestedDay or not t.suggestedTime:
            continue
        a = minutes(t.suggestedTime)
        b = a + t.durationMinutes
        if any(d == t.suggestedDay and a < e and s < b for d, s, e in taken):
            continue
        taken.append((t.suggestedDay, a, b))
        out.append(t)
    return out


def build_week(workspace: dict, exams: list[dict], raw_tasks=None) -> dict:
    courses = _courses(workspace)
    if not courses:
        return {"success": False, "message": "ما فيه مواد مسجّلة للطالب هذا الفصل. اطلب منه يرفع سجله أو جدوله أول."}
    slots = _slots(workspace)
    tasks = _with_exams(_asked(raw_tasks, courses) or _default(courses), exams)[:MAX_SESSIONS]
    req = GeneratePlanRequest(courses=courses, schedule=slots, preferences=_preferences(workspace))
    free = _free_windows_by_day(slots, min_chunk_minutes=AI_SESSION_MIN, energy_peak=req.preferences.energyPeak)
    week = StudyPlan(overview="", tasks=tasks)
    week, _ = sanitize_ai_plan_tasks(week, {c.code: c for c in courses})
    week, _ = repair_ai_task_placements(week, req, free)
    week = week.model_copy(update={"tasks": _clear(week.tasks, slots)})
    if not week.tasks:
        return {"success": False, "message": "ما لقيت وقت فاضي يكفي لجلسة في أسبوع الطالب."}
    week = recompute_daily_summaries(week)
    now = ((workspace.get("plan") or {}).get("plan") or {}).get("tasks") or []
    replaces = sum(1 for t in now if isinstance(t, dict) and not t.get("targetDate"))
    return {
        "success": True,
        "proposed": True,
        "plan": week.model_dump(),
        "sessions": len(week.tasks),
        "replaces": replaces,
        "message": (
            f"هذا اقتراح من {len(week.tasks)} جلسات ولم يُحفظ. يظهر للطالب في بطاقة تحت ردك. "
            "قل له في جملة أو جملتين وش الفكرة، وإنه يضغط «اعتمدها» إذا عجبته. "
            "لا تعدّد الجلسات، ولا تقل إنك حفظت أو جدولت شيئًا."
        ),
    }


async def propose_week(ctx: ToolContext, args: dict) -> dict:
    loop = asyncio.get_running_loop()
    workspace = await loop.run_in_executor(None, lambda: load_workspace_sync(ctx.user_id, ctx.db, with_chats=False))
    exams = await loop.run_in_executor(None, lambda: upcoming(load_exams(ctx.user_ref)))
    return build_week(workspace, exams, args.get("tasks"))
