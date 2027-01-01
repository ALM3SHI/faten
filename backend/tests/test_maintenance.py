"""What the audit of 31 December 2026 found, kept from coming back."""

import asyncio
import datetime as dt
import time
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from starlette.exceptions import HTTPException

import main
from agent import tools_executor
from agent.tools import _common as common, gpa, week_proposal
from common.body_limit import MAX_REQUEST_BYTES, BodyLimit
from auth import admin
from services import pomodoro, push, quota, student_tools as st, workspace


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
    monkeypatch.setattr(workspace, "normalize_chats", lambda *a: pytest.fail("not needed"))
    assert workspace.load_workspace_sync("u1", fake_db, with_chats=False)["chats"] == {"threads": []}


def test_what_the_student_prefers_reaches_the_agent():
    """The tool saved under one name and the prompt read another."""
    prefs = common.apply_learning_preference({}, "best_time", "ليلي")
    prefs = common.apply_learning_preference(prefs, "focus_length", "45")
    prefs = common.apply_learning_preference(prefs, "method", "سمعي")
    assert prefs == {"energyPeak": "night", "pomodoroFocus": 45, "learningStyle": "auditory"}
    assert common.preferences_for_agent({"preferences": {**prefs, "dayOff": "friday"}}) == {
        "best_time": "night", "focus_length": 45, "method": "auditory", "day_off": "friday"}
    # what every account starts with was never said by the student
    assert "method" not in common.preferences_for_agent({"preferences": {"learningStyle": "visual"}})
    for field, value in (("method", "أي شي"), ("best_time", ""), ("focus_length", "طويل"), ("stress_level", "؟")):
        with pytest.raises(ValueError):
            common.apply_learning_preference({}, field, value)


def test_one_bad_preference_does_not_cost_the_rest_day():
    saved = {"dayOff": "sunday", "learningStyle": "بصري", "pomodoroFocus": 45}
    got = week_proposal._preferences({"profile": {"preferences": saved}})
    assert (got.dayOff, got.pomodoroFocus, got.learningStyle) == ("sunday", 45, "visual")


def test_a_deleted_conversation_leaves_no_copy(fake_db):
    user = fake_db.collection("users").document("u1")
    user.collection("chats").document("t1").set({"id": "t1", "conversationId": "conv_1"})
    for conv in ("conv_1", "conv_2"):
        old = user.collection("chat_history").document(conv)
        old.set({"lastMessage": "سر"})
        old.collection("messages").document("m1").set({"content": "سر"})
    workspace.delete_chat_thread_sync("u1", fake_db, "t1")
    left = [p for p in fake_db.store if "chat_history" in p]
    assert left and all("conv_2" in p for p in left)


def test_a_body_that_hides_its_size_is_not_read_whole():
    seen = []

    async def app(scope, receive, send):
        while True:
            message = await receive()
            seen.append(len(message["body"]))
            if not message["more_body"]:
                return

    async def endless():
        return {"type": "http.request", "body": b"x" * 10, "more_body": True}

    with pytest.raises(HTTPException) as err:
        asyncio.run(BodyLimit(app, 35)({"type": "http", "headers": []}, endless, None))
    assert err.value.status_code == 413 and sum(seen) <= 35


def test_a_body_too_large_is_refused_in_arabic():
    r = TestClient(main.app).post("/api/chat", content=b"{}", headers={"Content-Length": str(MAX_REQUEST_BYTES + 1)})
    assert r.status_code == 413 and "أكبر" in r.json()["detail"]


def test_reminders_read_devices_not_every_student(fake_db):
    for uid in ("u1", "u2", "u3"):
        fake_db.collection("users").document(uid).set({"uid": uid})
    for d in ("a", "b"):
        fake_db.collection("users").document("u2").collection("devices").document(d).set({"token": d})
    assert push.users_with_devices(fake_db) == ["u2"]


def test_opening_the_site_reads_recent_sessions_only(fake_db):
    done = fake_db.collection("users").document("u1").collection("completed_sessions")
    today = pomodoro._now().strftime("%Y-%m-%d")
    done.document("old").set({"type": "focus", "date": "2025-01-01", "duration": 25})
    done.document("new").set({"type": "focus", "date": today, "duration": 25})
    stats = pomodoro.get_pomodoro_stats_sync("u1", fake_db)
    assert (stats["todaySessions"], stats["currentStreak"], stats["totalSessions"]) == (1, 1, 1)


def test_a_student_costs_no_admin_lookup(monkeypatch):
    asked = []
    monkeypatch.setattr(admin.auth, "verify_id_token", lambda t, check_revoked=False: asked.append(check_revoked) or {"email": "s@x.test", "email_verified": True, "uid": "u1"})
    with pytest.raises(HTTPException) as err:
        admin.require_admin("Bearer t")
    assert err.value.status_code == 403 and asked == [False]
