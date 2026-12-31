"""What the audit of 31 December 2026 found, kept from coming back."""

import asyncio
import datetime as dt
import time
from types import SimpleNamespace

import pytest

from agent import tools_executor
from agent.tools import gpa
from services import push, quota, student_tools as st, workspace


def test_finals_belong_to_their_term():
    """Counted against the next term's lectures, a student within the limit was told they were barred."""
    first = st.current_term(dt.date(2026, 11, 1))
    assert st.current_term(dt.date(2026, 12, 31)).term == first.term
    assert st.current_term(dt.date(2027, 1, 12)).term != first.term


def test_no_absence_warning_once_teaching_has_ended(monkeypatch, fake_db):
    monkeypatch.setattr(push, "load_prefs", lambda db, uid: {"exams": False, "attendance": True, "reviews": False, "lectures": False})
    monkeypatch.setattr("services.agent_student_tools._load_schedule", lambda db, uid: pytest.fail("nothing to warn of"))
    assert push.daily_items(fake_db, "u1", dt.date(2026, 12, 31)) == []


def test_a_slow_tool_does_not_hold_the_server(monkeypatch, fake_db):
    async def slow(ctx, args):
        time.sleep(0.4)  # a Firestore call: it blocks its thread
        return {"success": True}

    monkeypatch.setitem(tools_executor.TOOL_HANDLERS, "slow", slow)

    async def main():
        task = asyncio.create_task(tools_executor.execute_tool("slow", {}, "u1", fake_db))
        beats = 0
        while not task.done():
            await asyncio.sleep(0.02)
            beats += 1
        return beats, task.result()

    beats, result = asyncio.run(main())
    assert result == {"success": True} and beats > 8


def test_credits_come_back_when_nothing_came_of_them(monkeypatch):
    back = []
    monkeypatch.setattr(quota, "require_ai_credits", lambda uid, cost: "2026-12-31")
    monkeypatch.setattr(quota, "refund_ai_credits", lambda uid, cost, day: back.append((cost, day)))

    async def ask(fails):
        async with quota.paid("u1", 5):
            if fails:
                raise RuntimeError("model down")
        return "ok"

    assert asyncio.run(ask(False)) == "ok" and back == []
    with pytest.raises(RuntimeError):
        asyncio.run(ask(True))
    assert back == [(5, "2026-12-31")]


def test_a_withdrawn_course_is_not_a_zero(monkeypatch):
    saved = {}
    rows = [{"code": "A", "nameAr": "شبكات", "grade": "A+", "creditHours": 3}, {"code": "B", "nameAr": "فيزياء", "grade": "W", "creditHours": 3}]
    monkeypatch.setattr(gpa, "load_academic_record", lambda ref: {"completedCourses": rows})
    ctx = SimpleNamespace(user_ref=SimpleNamespace(set=lambda data, merge: saved.update(data)), now_iso="now")
    out = asyncio.run(gpa._analyze_transcript(ctx, {}))
    assert out["average_gpa"] == "4.0" and out["weaknesses"] == []
    assert saved["analysis"]["weaknesses"] == []


def test_a_terms_gpa_leaves_the_cumulative_one_alone():
    writes = []
    ref = SimpleNamespace(collection=lambda name: SimpleNamespace(add=lambda d: (None, SimpleNamespace(id="s1"))), set=lambda *a, **k: writes.append(a))
    out = asyncio.run(gpa._add_semester_gpa(SimpleNamespace(user_ref=ref, now_iso="now"), {"name": "الأول", "gpa": 2.1}))
    assert out["success"] and writes == []


def _week(*titles):
    return {"plan": {"tasks": [{"title": t, "suggestedDay": "الأحد", "suggestedTime": f"{10 + i}:00", "courseCode": f"C{i}"} for i, t in enumerate(titles)]}, "completed": []}


def test_one_session_said_done_is_one_session():
    week = _week("مراجعة الشبكات", "مراجعة قواعد البيانات", "حل تمارين")
    done = lambda s: [t["title"] for t in s["plan"]["tasks"] if t.get("done")]  # noqa: E731
    at = "2026-11-15T09:00:00+00:00"
    assert workspace.apply_complete_task(week, None, "مراجعة", done_at=at) is None  # which one?
    assert done(workspace.apply_complete_task(week, None, "الشبكات", done_at=at)) == ["مراجعة الشبكات"]
    assert len(workspace.matching_tasks(week["plan"]["tasks"], None, "مراجعة")) == 2


def test_the_agent_does_not_read_every_conversation(monkeypatch, fake_db):
    monkeypatch.setattr(workspace, "fetch_notifications", lambda ref: pytest.fail("not needed"))
    monkeypatch.setattr(workspace, "normalize_chats", lambda *a: pytest.fail("not needed"))
    assert workspace.load_workspace_sync("u1", fake_db, with_chats=False)["chats"] == {"threads": []}
