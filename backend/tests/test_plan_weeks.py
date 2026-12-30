"""A weekly session is done for the week it was done in, not for every week after;
and «مهام اليوم» are today's."""

import datetime as dt

import pytest

from services import workspace as ws

TASK = {"title": "مراجعة الشبكات", "courseCode": "CS4520", "courseName": "الشبكات", "suggestedDay": "الأحد", "suggestedTime": "16:00", "durationMinutes": 50}
KEY = "الأحد|16:00|CS4520"


def section(completed=(), **task):
    return {"plan": {"overview": "خطة", "tasks": [{**TASK, **task}]}, "model": "m", "generatedAt": None, "completed": list(completed)}


def done(sec, now):
    return ws.workspace_plan_to_active_plan(sec, now=now)["tasks"][0]["done"]


# 2027-01-05 is a Tuesday; its week starts on Sunday 2027-01-03
TUE = dt.datetime(2027, 1, 5, 12, tzinfo=dt.timezone.utc)
NEXT = TUE + dt.timedelta(days=7)


def test_done_this_week_is_not_done_next_week():
    sec = section([f"{KEY}|@2027-01-03"])
    assert done(sec, TUE) is True
    assert done(sec, NEXT) is False


def test_the_week_turns_at_midnight_in_makkah():
    sec = section([f"{KEY}|@2027-01-03"])
    assert done(sec, dt.datetime(2027, 1, 2, 20, 59, tzinfo=dt.timezone.utc)) is False  # Saturday 23:59
    assert done(sec, dt.datetime(2027, 1, 2, 21, 0, tzinfo=dt.timezone.utc)) is True  # Sunday 00:00


def test_marks_made_before_weeks_were_kept_count_for_the_week_of_the_change_only():
    sec = section([KEY])
    assert done(sec, dt.datetime(2026, 12, 30, 12, tzinfo=dt.timezone.utc)) is True
    assert done(sec, TUE) is False


def test_the_assistant_marks_this_week():
    updated = ws.apply_complete_task(section(), None, "الشبكات", done_at=TUE.isoformat())
    assert updated["completed"] == [f"{KEY}|@2027-01-03"]
    assert done(updated, TUE) is True
    assert done(updated, NEXT) is False
    again = ws.apply_complete_task(updated, None, "الشبكات", done_at=NEXT.isoformat())
    assert again["completed"] == [f"{KEY}|@2027-01-03", f"{KEY}|@2027-01-10"]  # last week's stays


def test_a_dated_item_is_done_for_good():
    sec = section([f"{KEY}|2027-01-03"], targetDate="2027-01-03")
    assert done(sec, TUE) is True and done(sec, NEXT) is True


def test_a_task_flagged_without_a_time_stays_done():
    assert done(section(done=True), TUE) is True


@pytest.mark.parametrize("day,name", [(3, "الأحد"), (4, "الإثنين"), (5, "الثلاثاء"), (6, "الأربعاء"), (7, "الخميس"), (8, "الجمعة"), (9, "السبت")])
def test_the_assistant_sees_the_tasks_of_today(day, name):
    from agent.prompts import today_name_ar

    assert today_name_ar(dt.date(2027, 1, day)) == name


def test_the_assistant_counts_the_days_to_an_exam_right(monkeypatch):
    from agent import prompts

    monkeypatch.setattr(prompts, "today_riyadh", lambda: dt.date(2027, 1, 5))
    exams = [{"subject": s, "date": d} for s, d in (("الشبكات", "2027-01-05"), ("قواعد", "2027-01-06"), ("نظم", "2027-01-10"))]
    plan = {"title": "خطة", "tasks": [{**TASK, "suggestedDay": "الثلاثاء", "title": "جلسة اليوم"}, {**TASK, "suggestedDay": "الإثنين", "title": "جلسة أمس"}]}
    text = prompts.build_system_prompt(user_data={}, upcoming_exams=exams, active_plan=plan)
    assert "الشبكات — 2027-01-05 (اليوم)" in text
    assert "قواعد — 2027-01-06 (بكرة)" in text
    assert "نظم — 2027-01-10 (بعد 5 يوم)" in text
    today_part = text.split("مهام اليوم:")[1].split("قادمة:")[0]
    assert "جلسة اليوم" in today_part and "جلسة أمس" not in today_part
