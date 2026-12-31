"""The agent's study week: proposed, never saved, and never on top of a lecture."""

import asyncio
import datetime as dt

import pytest

import services.exams as exams_mod
from agent.tools.week_proposal import build_week, propose_week

COURSES = [{"code": f"CS{n}", "nameAr": name, "creditHours": 3} for n, name in ((1, "الشبكات"), (2, "قواعد البيانات"), (3, "أمن المعلومات"), (4, "الذكاء"), (5, "الخوارزميات"))]
DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس"]
LECTURES = [{"day": d, "start_time": "08:00", "end_time": "12:00", "course_code": "CS1", "course_name": "الشبكات"} for d in DAYS]


def workspace(**more):
    return {"transcript": {"currentCourses": COURSES}, "schedule": {"schedule": LECTURES}, "profile": {"preferences": {"energyPeak": "morning", "dayOff": "friday"}}, "plan": {"plan": None}, **more}


def minutes(v):
    h, m = v.split(":")
    return int(h) * 60 + int(m)


@pytest.fixture(autouse=True)
def today(monkeypatch):
    monkeypatch.setattr(exams_mod, "today_riyadh", lambda: dt.date(2026, 11, 15))


@pytest.mark.parametrize("raw", [None, "[]", [{"title": "مراجعة", "subject": c["nameAr"], "duration": 60, "date": "2026-11-15"} for c in COURSES * 3]])
def test_nothing_stands_on_a_lecture_or_on_another_session(raw):
    r = build_week(workspace(), [], raw)
    assert r["success"] and r["proposed"] and 1 <= r["sessions"] <= 14
    taken = [(s["day"], minutes(s["start_time"]), minutes(s["end_time"])) for s in LECTURES]
    for t in r["plan"]["tasks"]:
        a = minutes(t["suggestedTime"])
        b = a + t["durationMinutes"]
        assert not any(d == t["suggestedDay"] and a < e and s < b for d, s, e in taken), t
        assert t["suggestedDay"] != "الجمعة"
        taken.append((t["suggestedDay"], a, b))


def test_a_course_with_an_exam_near_says_so():
    r = build_week(workspace(), [{"course_code": "CS2", "date": "2026-11-19"}])
    of_exam = [t for t in r["plan"]["tasks"] if t["courseCode"] == "CS2"]
    assert of_exam and all(t["priority"] == "high" and "اختبارها بعد 4 أيام" in t["reason"] for t in of_exam)


def test_it_says_what_it_would_replace_and_leaves_dated_items_out_of_the_count():
    old = {"plan": {"tasks": [{"title": "a"}, {"title": "b"}, {"title": "c", "targetDate": "2026-12-01"}]}}
    assert build_week(workspace(plan=old), [])["replaces"] == 2


def test_no_courses_is_said_not_invented():
    assert build_week({"transcript": {}, "schedule": {}}, [])["success"] is False


def test_proposing_writes_nothing(fake_db):
    fake_db.store[("users", "u1", "academic_record", "main")] = {"currentCourses": COURSES}
    fake_db.store[("users", "u1", "plan", "current")] = {"plan": {"tasks": [{"title": "حقي"}]}, "completed": ["x"]}
    before = {k: dict(v) for k, v in fake_db.store.items()}

    class Ctx:
        user_id, db = "u1", fake_db
        user_ref = fake_db.collection("users").document("u1")

    r = asyncio.run(propose_week(Ctx(), {}))
    assert r["success"] and r["replaces"] == 1
    assert fake_db.store == before
