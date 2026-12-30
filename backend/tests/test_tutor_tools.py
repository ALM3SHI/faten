"""Teaching tools of a lesson part: only valid, checked tools are kept; they are
written once per file, in the background, for old lessons too."""

import asyncio
import json

import pytest
from fastapi.testclient import TestClient

import main
from auth.dependencies import get_current_user
from pdf_factory import make_pdf
from services.tutor import schemas, tools, visuals
from tests_helpers import fake_ai

DIAGRAM = {
    "kind": "diagram", "title": "كيف تمر البيانات", "after": "how", "diagram_type": "flow", "direction": "lr",
    "nodes": ["cut | cut", "sort | sort", "uniq | uniq -c"], "edges": ["cut -> sort | المدن", "sort -> uniq | مرتبة"],
    "story": ["يرسل cut العمود الأول", "يرسل sort الأسطر مرتبة"],
}
TERMINAL = {"kind": "terminal", "title": "عدّ الأسطر", "after": "example", "runs": [{"command": "$ printf 'a\\nb\\n' | wc -l", "output": "2\n", "note": "سطران"}, {"command": "uniq -c f", "output": "      2 a\n      1 b\n", "note": "العدد ثم السطر"}]}
CODE = {"kind": "code", "title": "السكربت", "after": "code", "language": "Bash", "code": "set -e\necho hi", "notes": ["1 | يوقف عند أول خطأ", "2 | يطبع"]}
TABLE = {"kind": "table", "title": "الفرق", "after": "compare", "columns": ["الوجه", ">", ">>"], "rows": ["الملف موجود || يمسحه || يضيف له", "غير موجود || ينشئه || ينشئه"]}
CHART = {"kind": "chart", "title": "الزمن", "after": "", "bars": ["RAM | 100", "SSD | 1,500"], "unit": "ns"}
TRY = {"kind": "try", "title": "جرّب", "after": "summary", "question": "اكتب أمراً يعد المدن المختلفة", "hint": "ابدأ بـ cut", "solution": "`cut -d, -f1 f | sort -u | wc -l`"}
STEPS = {"kind": "steps", "title": "الصف", "after": "how", "layout": "row", "steps": ["enqueue 1 | 1", "enqueue 2 | 1, 2", "dequeue | 2"]}


# ── what is kept ──


def test_every_kind_is_read_into_its_own_shape():
    d = tools.normalize_tool(DIAGRAM)
    assert d["story"] == DIAGRAM["story"] and len(d["diagram"]["edges"]) == 2 and d["origin"] == "added"
    t = tools.normalize_tool(TERMINAL)
    assert t["runs"][0] == {"command": "printf 'a\\nb\\n' | wc -l", "output": "2", "note": "سطران"}  # a pipe is not a separator
    assert t["runs"][1]["output"] == "      2 a\n      1 b"  # printed as the program prints it
    c = tools.normalize_tool(CODE)
    assert c["language"] == "bash" and c["notes"][0] == {"from": 1, "to": 1, "text": "يوقف عند أول خطأ"}
    assert tools.normalize_tool(TABLE)["rows"][0] == {"cells": ["الملف موجود", "يمسحه", "يضيف له"]}
    ch = tools.normalize_tool(CHART)
    assert ch["bars"][1] == {"label": "SSD", "value": 1500.0} and ch["after"] == ""
    assert tools.normalize_tool(TRY)["solution"].startswith("`cut")
    assert len(tools.normalize_tool(STEPS)["steps"]) == 3


@pytest.mark.parametrize("raw", [
    None, "x", {}, {**TRY, "kind": "video"}, {**TRY, "title": " "}, {**TRY, "solution": ""},
    {**TERMINAL, "runs": []}, {**TERMINAL, "runs": TERMINAL["runs"][:1]}, {**TERMINAL, "runs": ["ls", "pwd"]}, {**CODE, "notes": ["9 | خارج الكود", "1 | سطر"]}, {**CODE, "code": "one"},
    {**TABLE, "rows": ["a || b", "c || d"]}, {**CHART, "bars": ["a | كثير", "b | 2"]}, {**CHART, "bars": ["a | 0", "b | 0"]},
    {**DIAGRAM, "edges": ["cut -> sort"]}, {**STEPS, "steps": ["a | 1", "b | 2"]},
])
def test_what_is_incomplete_is_dropped(raw):
    assert tools.normalize_tool(raw) is None


def test_a_story_that_does_not_match_the_arrows_is_left_out():
    assert tools.normalize_tool({**DIAGRAM, "story": ["واحد فقط"]})["story"] == []


def test_a_part_gets_at_most_three_tools_of_different_kinds():
    raw = {"segments": [{"index": 0, "tools": [TRY, TRY, DIAGRAM, TABLE, CODE]}, {"index": 7, "tools": [TRY]}, {"index": "x", "tools": [TRY]}]}
    got = tools.normalize_tools(raw, 2)
    assert list(got) == [0] and [t["kind"] for t in got[0]] == ["try", "diagram", "table"]


def test_nothing_stored_holds_a_list_inside_a_list():
    def walk(v, inside=False):
        if isinstance(v, list):
            assert not inside
            for x in v:
                walk(x, True)
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)
    walk([tools.normalize_tool(t) for t in (DIAGRAM, TERMINAL, CODE, TABLE, CHART, TRY, STEPS)])


def test_the_schemas_stay_small():
    assert len(json.dumps(schemas.TOOLS)) < 2500 and len(json.dumps(schemas.CHECK_TOOLS)) < 700


# ── writing, checking, keeping ──


@pytest.fixture
def api(fake_db, monkeypatch, settings):
    main.app.dependency_overrides[get_current_user] = lambda: "stu-tools"
    base = fake_ai(monkeypatch)
    calls = {"write": 0, "check": 0, "verdicts": None, "fail": False}

    async def ask(prompt, user, **kw):
        if kw.get("kind") == "tools":
            calls["write"] += 1
            if calls["fail"]:
                raise RuntimeError("busy")
            return {"segments": [{"index": 0, "tools": [DIAGRAM, TERMINAL, TRY]}, {"index": 1, "tools": [TABLE]}]}
        if kw.get("kind") == "tools_check":
            calls["check"] += 1
            return {"tools": calls["verdicts"] or [
                {"index": 1, "correct": True, "in_pages": True, "evidence": "cut then sort then uniq"},
                {"index": 2, "correct": False, "in_pages": False, "problem": "wc -l يطبع مسافات"},
                {"index": 3, "correct": True, "in_pages": True, "evidence": "the lecture counts cities too"},
                {"index": 4, "correct": True, "in_pages": True, "evidence": ""},
            ]}
        return await base(prompt, user, **kw)

    monkeypatch.setattr(tools.ai, "ask_json", ask)
    monkeypatch.setattr(settings, "COURSE_BACKGROUND", False)
    tools._day.update(day="", count=0)
    tools._failed.clear()
    jobs = {}
    monkeypatch.setattr(visuals, "spawn", lambda key, coro: jobs.update({key: coro}) or True)
    monkeypatch.setattr(visuals, "is_running", lambda key: key in jobs)
    try:
        yield TestClient(main.app), fake_db, settings, calls, jobs
    finally:
        for c in jobs.values():
            c.close()
        main.app.dependency_overrides.clear()


def lesson_open(http):
    """A lecture whose first lesson exists, as written before tools did."""
    s = http.post("/api/tutor/lectures", files={"file": ("a.pdf", make_pdf([["Stacks", "A stack is LIFO. Push adds on top, pop removes it."], ["Queues", "A queue is FIFO: first in, first out, like a line."]]), "application/pdf")}).json()
    lid, version = s["lecture"]["id"], s["state"]["version"]
    for _ in range(2):  # the map → the goal → the explanation
        version = http.post(f"/api/tutor/lectures/{lid}/step", json={"action": "next", "payload": {}, "version": version}).json()["state"]["version"]
    return lid, s["lecture"]["topics"][0]["id"]


def run(jobs):
    async def go():
        for key in list(jobs):
            if key.startswith("tools:"):
                await jobs.pop(key)
    asyncio.run(go())


def ask_for(http, lid, tid, segment=0):
    r = http.get(f"/api/tutor/lectures/{lid}/tools", params={"topic": tid, "segment": segment})
    assert r.status_code == 200, r.text
    return r.json()


def test_an_old_lesson_gets_its_tools_the_first_time_it_is_opened(api):
    http, db, settings, calls, jobs = api
    lid, tid = lesson_open(http)
    settings.COURSE_BACKGROUND = True
    assert ask_for(http, lid, tid) == {"status": "pending", "tools": []}  # not the last part: no video here
    assert ask_for(http, lid, tid)["status"] == "pending"
    run(jobs)
    got = ask_for(http, lid, tid)
    assert got["status"] == "ready"
    # the wrong one is gone; a problem to practise on is never «من محاضرتك»
    assert [(t["kind"], t["origin"]) for t in got["tools"]] == [("diagram", "lecture"), ("try", "added")]
    # …and that label needs the words of the pages that show it
    assert [(t["kind"], t["origin"]) for t in ask_for(http, lid, tid, 1)["tools"]] == [("table", "added")]
    assert calls["write"] == calls["check"] == 1  # once per file, whoever opens it
    assert ask_for(http, lid, tid, 99) == {"status": "none", "tools": []}
    lesson = next(v for k, v in db.store.items() if k[0] == "tutor_cache" and k[-1] == tid and "lessons" in k)
    assert lesson["questions"] and lesson["segments"]  # the lesson itself is untouched


def test_a_tool_that_was_not_checked_is_not_shown(api):
    http, _, settings, calls, jobs = api
    lid, tid = lesson_open(http)
    settings.COURSE_BACKGROUND = True
    calls["verdicts"] = [{"index": 3, "correct": True, "in_pages": False}]
    ask_for(http, lid, tid)
    run(jobs)
    assert [t["kind"] for t in ask_for(http, lid, tid)["tools"]] == ["try"]


def test_a_failure_saves_nothing_and_is_not_repeated_for_ever(api):
    http, _, settings, calls, jobs = api
    lid, tid = lesson_open(http)
    settings.COURSE_BACKGROUND = True
    calls["fail"] = True
    for _ in range(4):
        ask_for(http, lid, tid)
        try:
            run(jobs)
        except RuntimeError:
            pass
    assert calls["write"] == tools.MAX_FAILURES
    assert ask_for(http, lid, tid) == {"status": "none", "tools": []}


def test_the_daily_limit_and_the_switch_are_respected(api):
    http, _, settings, calls, jobs = api
    lid, tid = lesson_open(http)
    assert ask_for(http, lid, tid)["status"] == "none"  # background work off
    settings.COURSE_BACKGROUND = True
    settings.COURSE_TOOLS_PER_DAY = 0
    assert ask_for(http, lid, tid)["status"] == "none"
    assert not any(k.startswith("tools:") for k in jobs)


def test_another_students_lecture_is_not_readable(api):
    http, *_ = api
    lid, tid = lesson_open(http)
    main.app.dependency_overrides[get_current_user] = lambda: "someone-else"
    assert http.get(f"/api/tutor/lectures/{lid}/tools", params={"topic": tid, "segment": 0}).status_code == 404


def test_the_last_part_brings_the_video_or_what_to_search_for(api):
    http, db, *_ = api
    lid, tid = lesson_open(http)
    lesson = next(v for k, v in db.store.items() if k[0] == "tutor_cache" and k[-1] == tid and "lessons" in k)
    last = len(lesson["segments"]) - 1
    lesson["video"] = {"queries": ["stack data structure", "شرح المكدس", "a third"]}
    assert "searches" not in ask_for(http, lid, tid, 0)
    assert ask_for(http, lid, tid, last)["searches"] == ["stack data structure", "شرح المكدس"]
    lesson["videoResult"] = {"status": "ready", "video": {"id": "abc", "title": "Stacks", "channel": "CS", "seconds": 300}}
    got = ask_for(http, lid, tid, last)
    assert got["video"]["id"] == "abc" and "searches" not in got
