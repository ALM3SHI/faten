"""GPA: transcript analysis, GPA pathway prediction, and GPA history (UQU 4.00 scale)."""


from services.student import (
    academic_record_completed_courses,
    academic_record_current_courses,
    load_academic_record,
)

from common.grade_scale import GRADE_POINTS, NON_GPA_GRADES, POINTS_TO_GRADE
from agent.tools.context import ToolContext


async def _analyze_transcript(ctx: ToolContext, args: dict) -> dict:
    """5. Analyze Transcript"""
    user_ref = ctx.user_ref
    now_iso = ctx.now_iso
    # v3 source first: users/{uid}/academic_record/main.completedCourses
    record = load_academic_record(user_ref)
    courses = academic_record_completed_courses(record)

    # Legacy fallback: transcripts subcollection
    if not courses:
        snaps = (user_ref.collection("transcripts")
                 .order_by("createdAt", direction="DESCENDING")
                 .limit(1).get())
        docs = list(snaps)
        if docs:
            courses = docs[0].to_dict().get("courses", [])

    if not courses:
        return {"success": False, "message": "لا يوجد سجل أكاديمي محفوظ بعد"}

    # Official UQU 4.00 grade-point scale (common/grade_scale.py).
    GP = GRADE_POINTS

    scored = []
    for c in courses:
        grade_str = c.get("grade", "")
        gp = GP.get(grade_str)
        if gp is None:
            # v3 enriched courses carry a numeric `gradePoints` too —
            # use it before falling back to numeric parse.
            gp_num = c.get("gradePoints")
            if gp_num is not None:
                try:
                    gp = float(gp_num)
                except (ValueError, TypeError):
                    gp = 0
            else:
                try:
                    gp = float(grade_str)
                except (ValueError, TypeError):
                    gp = 0
        # Normalize display name across schemas (flat vs enriched).
        display_name = c.get("name") or c.get("nameAr") or c.get("nameEn") or ""
        scored.append({**c, "name": display_name, "gp": gp})

    # Thresholds on the UQU 4.00 scale: < 2.00 (below C) = weakness;
    # ≥ 3.75 (A or A+) = strength.
    weaknesses = sorted([c for c in scored if c["gp"] < 2.0], key=lambda x: x["gp"])
    strengths = [c for c in scored if c["gp"] >= 3.75]

    if scored:
        total_weighted = sum(c["gp"] * (c.get("credit_hours") or c.get("creditHours") or 3) for c in scored)
        total_hours = sum((c.get("credit_hours") or c.get("creditHours") or 3) for c in scored)
        avg_gpa = round(total_weighted / total_hours, 2) if total_hours else 0
    else:
        avg_gpa = 0

    # Save analysis to Firestore
    user_ref.update({
        "analysis.weaknesses": [c.get("name", "") for c in weaknesses],
        "analysis.strengths":  [c.get("name", "") for c in strengths],
        "analysis.cgpa":       avg_gpa,
        "analysis.updatedAt":  now_iso,
    })

    return {
        "success": True,
        "focus": args.get("focus", "full"),
        "weaknesses":    [f"{c.get('name', '')} ({c.get('grade', '')})" for c in weaknesses[:5]],
        "strengths":     [f"{c.get('name', '')} ({c.get('grade', '')})" for c in strengths[:5]],
        "total_courses": len(courses),
        "average_gpa":   str(avg_gpa),
    }


def _hours(c: dict) -> float:
    return float(c.get("credit_hours") or c.get("creditHours") or 3)


def _points(c: dict) -> float | None:
    """A completed course's grade points; None when it is not in the average (W, NP…)."""
    grade = str(c.get("grade") or "").strip()
    if grade.upper() in NON_GPA_GRADES:
        return None
    for value in (GRADE_POINTS.get(grade), c.get("gradePoints"), grade):
        try:
            return float(value)
        except (TypeError, ValueError):
            continue
    return None


def _grade_for(needed: float) -> tuple[str, float]:
    """The lowest letter that is enough: a nearer one below it would fall short."""
    points = min((p for p in POINTS_TO_GRADE if p >= min(4.0, needed) - 1e-9), default=4.0)
    return POINTS_TO_GRADE[points], points


async def _predict_gpa_pathway(ctx: ToolContext, args: dict) -> dict:
    """11. Predict GPA Pathway — the verdict «معدّلي» shows: the average over the rest of the plan."""
    from routers.analytics import _compute_target_analysis
    from services.agent_student_tools import plan_hours

    snap = ctx.user_ref.get()
    udata = (snap.to_dict() or {}) if snap.exists else {}
    profile = udata.get("profile") or {}
    record = load_academic_record(ctx.user_ref)

    completed = academic_record_completed_courses(record)
    if not completed:
        # accounts from before academic_record
        old = list(ctx.user_ref.collection("transcripts").order_by("createdAt", direction="DESCENDING").limit(1).get())
        completed = (old[0].to_dict() or {}).get("courses", []) if old else []

    graded = points = passed = 0.0
    for c in completed:
        gp = _points(c)
        if gp is None:
            continue
        graded += _hours(c)
        points += gp * _hours(c)
        passed += _hours(c) if gp > 0 else 0
    stored = record.get("earnedHours") if record.get("earnedHours") is not None else profile.get("earnedHours")
    earned = float(stored if stored is not None else passed)
    if not graded:
        graded = earned
        points = float(record.get("gpa") or profile.get("currentGpa") or 0) * graded
    gpa = points / graded if graded else 0.0

    target = float(args.get("target_gpa") or profile.get("targetGpa") or 0)
    plan = plan_hours(udata, record)
    remaining = None if plan is None else max(0, round(float(plan) - earned))
    verdict = _compute_target_analysis(gpa, graded, target, remaining)

    out = {
        "success": True,
        "status": verdict.status,
        "message": verdict.message,
        "current_gpa": f"{gpa:.2f}",
        "target_gpa": f"{target:.2f}" if target else None,
        "remaining_plan_hours": remaining,
    }
    if verdict.status == "no_target":
        return {**out, "success": False, "message": "ما فيه هدف محفوظ. اسأل الطالب كم المعدل اللي يبغاه."}
    if verdict.status == "no_plan":
        return {**out, "success": False, "message": "ما أعرف ساعات خطة الطالب، وبدونها ما ينحسب المطلوب. اطلب منه يكتبها في «معدّلي» (/record)."}
    if verdict.status == "complete":
        return out
    if verdict.status == "impossible":
        best = (points + 4.0 * remaining) / (graded + remaining)
        return {**out, "highest_reachable_gpa": f"{int(best * 100 + 1e-6) / 100:.2f}"}

    need = verdict.required
    out["required_average_for_the_rest"] = f"{need:.2f}"
    current = academic_record_current_courses(record) or profile.get("courses") or []
    if not current:
        return out

    # What this term alone can do, so nobody is promised the target by its end.
    hours = sum(_hours(c) for c in current)
    out["best_gpa_after_this_term"] = f"{int((points + 4.0 * hours) / (graded + hours) * 100 + 1e-6) / 100:.2f}"
    scenario = args.get("scenario", "balanced")
    targets = []
    for c in current:
        difficulty = c.get("difficulty", "medium")
        aim = need
        if scenario == "ambitious" or (scenario == "minimum" and difficulty == "easy"):
            aim += 0.5
        elif scenario == "minimum" and difficulty == "hard":
            aim -= 0.5
        letter, gp = _grade_for(aim)
        targets.append({
            "course": c.get("name") or c.get("nameAr") or c.get("nameEn") or "مادة",
            "credit_hours": _hours(c), "needed_grade": letter, "needed_gp": gp, "difficulty": difficulty,
        })
    return {**out, "current_semester_hours": hours, "scenario": scenario, "course_targets": targets}


async def _get_gpa_history(ctx: ToolContext, args: dict) -> dict:
    """16. Get GPA History — term by term, from the transcript the student uploaded."""
    from routers.analytics import _build_chart_series
    from schemas.analytics import CourseItem

    limit = max(1, min(20, int(args.get("limit") or 20)))
    courses = []
    for c in academic_record_completed_courses(load_academic_record(ctx.user_ref)):
        try:
            courses.append(CourseItem(
                code=str(c.get("code") or ""), credits=int(float(c.get("creditHours") or c.get("credit_hours") or 0)),
                grade=str(c.get("grade") or ""), gradePoints=c.get("gradePoints"), semester=str(c.get("semester") or ""),
            ))
        except (TypeError, ValueError):
            continue  # one unreadable row must not hide the rest
    # the same series the «معدّلي» page draws, so the two never disagree
    semesters = [p.model_dump() for p in _build_chart_series(courses)]
    if not semesters:
        # terms the student told the agent about, when there is no transcript
        snaps = ctx.user_ref.collection("semesters").order_by("createdAt", direction="ASCENDING").limit(limit).get()
        semesters = [{"semester": d.get("name"), "term_gpa": d.get("gpa")} for d in (s.to_dict() or {} for s in snaps)]
    if not semesters:
        return {"success": False, "message": "ما فيه سجل أكاديمي محفوظ. اطلب من الطالب يرفع سجله من صفحة السجل (/transcript)."}
    return {"success": True, "semesters": semesters[-limit:], "count": len(semesters)}


async def _add_semester_gpa(ctx: ToolContext, args: dict) -> dict:
    """17. Add Semester GPA"""
    user_ref = ctx.user_ref
    now_iso = ctx.now_iso
    semester = {
        "name":      args["name"],
        "gpa":       float(args["gpa"]),
        "hours":     args.get("hours", 0),
        "createdAt": now_iso,
    }
    _, ref = user_ref.collection("semesters").add(semester)
    # Sync canonical goals.currentGpa (workspace / profile UI read path).
    snap = user_ref.get()
    user_data = snap.to_dict() if snap.exists else {}
    goals = dict(user_data.get("goals") or {})
    goals["currentGpa"] = float(args["gpa"])
    user_ref.set(
        {
            "goals": goals,
            "lastUpdated": now_iso,
            "updatedAt": now_iso,
        },
        merge=True,
    )
    return {
        "success": True,
        "id": ref.id,
        "message": f"تم تسجيل {args['name']} بمعدل {args['gpa']} / 4.00",
    }


HANDLERS = {
    "analyze_transcript": _analyze_transcript,
    "predict_gpa_pathway": _predict_gpa_pathway,
    "get_gpa_history": _get_gpa_history,
    "add_semester_gpa": _add_semester_gpa,
}
