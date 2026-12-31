"""Schedule & study plan: exams, study plans/tasks, client actions, attendance and the day timetable."""

import copy
import logging

from services.workspace import (
    apply_complete_task,
    apply_modify_study_session,
    load_plan_for_tool_mutation_sync,
    load_workspace_sync,
    matching_tasks,
    upsert_plan_current_sync,
)

from services.exams import (
    conflicts as exam_conflicts,
    load_exams,
    normalize_date,
    normalize_exam,
    normalize_time,
    upcoming,
    upcoming_summary,
)
from agent.tools.context import ToolContext
from agent.tools.week_proposal import propose_week
from agent.tools._common import (
    ALLOWED_CLIENT_ACTION_TYPES,
    check_time_conflict,
    to_int,
)

logger = logging.getLogger(__name__)


async def _emit_client_action(ctx: ToolContext, args: dict) -> dict:
    """0. Emit Client Action (no Firestore write — the frontend dispatcher picks this up from actions_log and mutates a Zustand store)"""
    user_id = ctx.user_id
    db = ctx.db
    action_type = str(args.get("type", "")).strip().upper()
    payload = args.get("payload") or {}
    if not isinstance(payload, dict):
        payload = {}
    if action_type not in ALLOWED_CLIENT_ACTION_TYPES:
        return {
            "success": False,
            "client_only": True,
            "message": f"نوع إجراء غير معروف: {action_type}. الأنواع المسموح بها: {sorted(ALLOWED_CLIENT_ACTION_TYPES)}",
        }
    if action_type == "ADD_TASK":
        target_date = payload.get("targetDate")
        suggested_time = payload.get("suggestedTime")
        suggested_day = payload.get("suggestedDay")
        duration = to_int(payload.get("durationMinutes"), 25)
        course_code = str(payload.get("courseCode") or "").strip()

        loop = __import__('asyncio').get_running_loop()
        ws = await loop.run_in_executor(None, lambda: load_workspace_sync(user_id, db, with_chats=False))

        # Course Validation
        if course_code and course_code != "OTHER":
            transcript = ws.get("transcript", {})
            current_courses = transcript.get("currentCourses", [])
            valid_codes = set()
            for c in current_courses:
                if isinstance(c, dict):
                    code = c.get("code") or c.get("course_code") or c.get("courseCode")
                    if code:
                        valid_codes.add(str(code).upper())
                elif isinstance(c, str):
                    valid_codes.add(c.upper())

            if course_code.upper() not in valid_codes:
                payload["courseCode"] = "OTHER"
                payload["courseName"] = "أخرى"
        elif not course_code:
            payload["courseCode"] = "OTHER"
            payload["courseName"] = "أخرى"

        # Time Conflict Validation
        if suggested_time and (target_date or suggested_day):
            schedule_data = ws.get("schedule", {}).get("schedule", []) if isinstance(ws.get("schedule"), dict) else ws.get("schedule", [])

            plan_section = ws.get("plan", {})
            active_plan_tasks = []
            if isinstance(plan_section, dict) and isinstance(plan_section.get("plan"), dict):
                active_plan_tasks = plan_section["plan"].get("tasks", [])

            conflict = check_time_conflict(target_date, suggested_time, duration, schedule_data, active_plan_tasks, suggested_day)
            if conflict:
                return {
                    "success": False,
                    "client_only": True,
                    "message": f"عذراً، {conflict} يرجى اقتراح وقت آخر.",
                }

    return {
        "success": True,
        "client_only": True,
        "client_action": {"type": action_type, "payload": payload},
        "message": f"تم تجهيز إجراء {action_type} لتنفيذه على واجهة الطالب.",
    }


def _same_course(a: dict, b: dict) -> bool:
    if a.get("course_code") and b.get("course_code"):
        return a["course_code"] == b["course_code"]
    return a["subject"].strip().lower() == b["subject"].strip().lower()


async def _add_upcoming_exam(ctx: ToolContext, args: dict) -> dict:
    """1. Add Exam — same document shape as the /exams page (services/exams.py)."""
    user_ref = ctx.user_ref
    now_iso = ctx.now_iso
    date = normalize_date(args.get("date"))
    if not date:
        return {"success": False, "message": "تاريخ الاختبار غير واضح. اطلب من الطالب التاريخ بصيغة يوم/شهر/سنة."}
    raw = {
        "subject":          str(args.get("subject") or "").strip() or args.get("course_code") or "اختبار",
        "date":             date,
        "time":             normalize_time(args.get("time")),
        "course_code":      args.get("course_code"),
        "duration_minutes": args.get("duration_minutes"),
        "location":         args.get("location"),
        "exam_type":        args.get("exam_type", "exam"),
        "notes":            args.get("notes", ""),
    }
    clean = normalize_exam("new", raw)
    # asked twice, or sent again after the reply was lost: one exam, not two
    same = next((e for e in load_exams(user_ref) if not e["done"] and e["date"] == date and _same_course(e, clean)), None)
    if same:
        return {
            "success": True,
            "already": True,
            "id": same["id"],
            "exam": same,
            "message": f"اختبار \"{same['subject']}\" بتاريخ {date} مسجّل من قبل، ولم يُضف مرة ثانية.",
        }
    doc = {k: v for k, v in clean.items() if k != "id"}
    doc.update({"createdAt": now_iso, "updatedAt": now_iso, "source": "agent"})
    _, ref = user_ref.collection("exams").add(doc)
    exam = {**doc, "id": ref.id}
    clashes = [c for c in exam_conflicts(upcoming(load_exams(user_ref))) if ref.id in c["exams"]]
    result = {
        "success": True,
        "id": ref.id,
        "exam": exam,
        "message": f"تم تسجيل اختبار \"{exam['subject']}\" بتاريخ {exam['date']} — يظهر في صفحة الاختبارات.",
    }
    if clashes:
        other = [s for s in clashes[0]["subjects"] if s != exam["subject"]] or clashes[0]["subjects"]
        result["warning"] = (
            f"تنبيه: يتعارض مع اختبار {other[0]} في نفس الوقت."
            if clashes[0]["kind"] == "overlap"
            else f"تنبيه: في نفس اليوم اختبار {other[0]} أيضاً."
        )
    return result


async def _get_upcoming_exams(ctx: ToolContext, args: dict) -> dict:
    """7. Get Upcoming Exams — next exam, countdown and conflicts."""
    limit = max(1, min(20, to_int(args.get("limit"), 10)))
    return upcoming_summary(load_exams(ctx.user_ref), limit=limit)


def _tasks(section: dict) -> list[dict]:
    return [t for t in (section.get("plan") or {}).get("tasks") or [] if isinstance(t, dict)]


async def _complete_task(ctx: ToolContext, args: dict) -> dict:
    """9. Complete Task"""
    user_ref = ctx.user_ref
    now_iso = ctx.now_iso
    _, section = load_plan_for_tool_mutation_sync(user_ref)
    if not section:
        return {"success": False, "message": "لا توجد خطة نشطة"}

    search_name = args.get("task_name") or args.get("task_title", "")
    before = _tasks(section)
    updated = apply_complete_task(
        copy.deepcopy(section),
        args.get("task_id"),
        search_name,
        done_at=now_iso,
    )
    if not updated:
        several = matching_tasks(before, args.get("task_id"), (search_name or "").strip())
        if len(several) > 1:
            return {"success": False, "message": "أكثر من جلسة بهذا الاسم. اسأل الطالب أيها يقصد.", "candidates": [{"title": t.get("title"), "day": t.get("suggestedDay"), "time": t.get("suggestedTime"), "id": t.get("id")} for t in several[:6]]}
        return {"success": False, "message": "لم يتم العثور على المهمة"}

    upsert_plan_current_sync(user_ref, updated)
    changed = next((t for t, old in zip(_tasks(updated), before) if t.get("done") and not old.get("done")), None)
    marks = set(updated.get("completed") or []) - set(section.get("completed") or [])
    # `task`: what the page's card names, and what its undo unticks
    task = changed or next((t for t in _tasks(updated) if any(m.startswith(f"{t.get('suggestedDay')}|{t.get('suggestedTime')}|") for m in marks)), None)
    return {"success": True, "message": "تم تحديد المهمة كمنجزة", **({"task": task} if task else {})}


async def _modify_study_session(ctx: ToolContext, args: dict) -> dict:
    """═══════════════════════════════════════════════════════════════ SUPER-AGENT TOOLS (v2.0) ═══════════════════════════════════════════════════════════════ 10. Modify Study Session"""
    user_ref = ctx.user_ref
    now_iso = ctx.now_iso
    _, section = load_plan_for_tool_mutation_sync(user_ref)
    if not section:
        return {"success": False, "message": "لا توجد خطة دراسية نشطة لتعديلها"}

    search_name = args.get("task_name") or args.get("task_id", "")
    changes = []

    if args.get("new_date"):
        changes.append(f"التاريخ → {args['new_date']}")
    if args.get("new_time"):
        changes.append(f"الوقت → {args['new_time']}")
    if args.get("new_duration"):
        changes.append(f"المدة → {args['new_duration']} دقيقة")
    if args.get("new_subject"):
        changes.append(f"المادة → {args['new_subject']}")
    if args.get("new_priority"):
        changes.append(f"الأولوية → {args['new_priority']}")

    if not changes:
        return {"success": False, "message": "لم يتم تحديد أي تغييرات"}

    before = copy.deepcopy(_tasks(section))
    updated = apply_modify_study_session(copy.deepcopy(section), args, now_iso=now_iso)
    if not updated:
        return {
            "success": False,
            "message": f"لم أجد مهمة باسم '{search_name}' في الخطة الحالية",
        }

    upsert_plan_current_sync(user_ref, updated)

    # one task changes and the order stays, so the pair that differs is it:
    # `before` is what the page's undo puts back
    pair = next(((old, t) for old, t in zip(before, _tasks(updated)) if old != t), None)
    modified_task = pair[1] if pair else None

    changes_str = "، ".join(changes)
    title = (modified_task or {}).get("title", "")
    return {
        "success": True,
        "message": f"تم تعديل \"{title}\": {changes_str}",
        "modified_task": modified_task,
        "before": pair[0] if pair else None,
    }


async def _student_tools(ctx: ToolContext, args: dict) -> dict:
    """Student tools: attendance & daily schedule"""
    tool_name = ctx.tool_name
    user_id = ctx.user_id
    db = ctx.db
    from services.agent_student_tools import run_student_tool
    return run_student_tool(tool_name, args, user_id, db)


HANDLERS = {
    "emit_client_action": _emit_client_action,
    "add_upcoming_exam": _add_upcoming_exam,
    "get_upcoming_exams": _get_upcoming_exams,
    "create_study_plan": propose_week,
    "complete_task": _complete_task,
    "modify_study_session": _modify_study_session,
    # an older conversation may still ask for it by this name
    "generate_semester_master_plan": propose_week,
    "get_attendance_status": _student_tools,
    "record_absence": _student_tools,
    "get_day_schedule": _student_tools,
    "get_graduation_progress": _student_tools,
}
