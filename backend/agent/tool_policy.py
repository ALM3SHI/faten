"""
Which tools the agent may use for a message.

Before: each heuristic intent unlocked a hand-picked subset (often a single
tool), so a question routed to the "wrong" intent simply could not be
answered. Now every message that reaches the model gets *all read-only
tools*, so the model itself picks the right one; tools that change the
student's plan/profile are added only for intents where the student is
asking for changes or advice.
"""

from __future__ import annotations

from agent.tools_schema import TOOLS_SCHEMA, get_dynamic_calendar_tool

# Safe to expose on every message: they only read, or make a small change
# the student explicitly asked for and can undo from the UI.
SAFE_TOOLS = frozenset({
    "get_student_data",
    "analyze_transcript",
    "get_upcoming_exams",
    "get_gpa_history",
    "predict_gpa_pathway",
    "get_course_info",
    "get_course_reviews",
    "get_calendar_info",
    "search_regulations",
    "get_university_news",
    "get_attendance_status",
    "get_day_schedule",
    "get_graduation_progress",
    "get_academic_plan",
    "record_absence",
    # what a student asks for in passing, whatever the message looks like it is
    # about: each shows what it did with an undo, or only proposes
    "add_upcoming_exam",
    "create_study_plan",
    "complete_task",
    "modify_study_session",
    "emit_client_action",
    "remember_fact",
    "forget_fact",
    "navigate_to_page",
    "change_theme",
})

# Intents where the student asks the agent to change things or plan for them.
ACTION_INTENTS = frozenset({
    "SCHEDULE_TASK",
    "PLAN_OR_STUDY_ADVICE",
    "GPA_IMPROVEMENT",
    "FULL_ACADEMIC_ANALYSIS",
    "GPA_QUERY",
    "SEMESTER_QUERY",
    "UNKNOWN",
})


def _name(tool: dict) -> str:
    return tool.get("function", {}).get("name", "")


def tools_for_intent(intent: str) -> list[dict]:
    tools = TOOLS_SCHEMA if intent in ACTION_INTENTS else [t for t in TOOLS_SCHEMA if _name(t) in SAFE_TOOLS]
    # the calendar tool says what day it is: today, not the day the server started
    return [get_dynamic_calendar_tool() if _name(t) == "get_calendar_info" else t for t in tools]


def tool_names(tools: list[dict]) -> list[str]:
    return [_name(t) for t in tools]
