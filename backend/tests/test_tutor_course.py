"""A lecture belongs to one of the student's courses: chosen at upload, kept
through background preparation, changed or removed later, private to the student."""

import asyncio

import pytest
from fastapi.testclient import TestClient

import main
from auth.dependencies import get_current_user
from pdf_factory import make_pdf
from schemas.tutor import course_key
from services.tutor import visuals
from tests_helpers import fake_ai

PDF = make_pdf([["Stacks", "A stack is a LIFO structure. Push adds on top, pop removes from the top."]])


@pytest.fixture
def api(fake_db, monkeypatch, settings):
    who = {"uid": "stu-course"}
    main.app.dependency_overrides[get_current_user] = lambda: who["uid"]
    fake_ai(monkeypatch)
    try:
        yield TestClient(main.app), fake_db, settings, who
    finally:
        main.app.dependency_overrides.clear()


def upload(http, course=None):
    data = {"background": "true"} | ({"course": course} if course is not None else {})
    return http.post("/api/tutor/lectures", files={"file": ("ds.pdf", PDF, "application/pdf")}, data=data)


def row(http):
    return http.get("/api/tutor/lectures").json()["lectures"][0]


def test_one_spelling_per_course():
    assert course_key(" cs 2352 ") == course_key("CS-2352") == "CS2352"
    assert course_key(None) == course_key("  ") == ""


def test_the_course_chosen_at_upload_is_kept(api):
    http, _, _, _ = api
    assert upload(http, "cs 2352").status_code == 200
    assert row(http)["courseCode"] == "CS2352"
    # the same file again without a course keeps it; with another course moves it
    upload(http)
    assert row(http)["courseCode"] == "CS2352"
    upload(http, "CS1701")
    assert row(http)["courseCode"] == "CS1701"


def test_a_lecture_can_be_linked_moved_and_unlinked_later(api):
    http, _, _, _ = api
    lid = upload(http).json()["lecture"]["id"]
    before = row(http)
    assert before["courseCode"] is None
    assert http.put(f"/api/tutor/lectures/{lid}/course", json={"course": "CS-2352"}).json() == {"courseCode": "CS2352"}
    after = row(http)
    assert after["courseCode"] == "CS2352"
    assert after["updatedAt"] == before["updatedAt"]  # linking is not studying
    http.put(f"/api/tutor/lectures/{lid}/course", json={"course": ""})
    assert row(http)["courseCode"] is None


def test_the_course_survives_background_preparation_and_a_resume(api, monkeypatch):
    http, _, settings, _ = api
    monkeypatch.setattr(settings, "COURSE_BACKGROUND", True)
    jobs = {}
    monkeypatch.setattr(visuals, "spawn", lambda key, coro: jobs.update({key: coro}) or True)
    monkeypatch.setattr(visuals, "is_running", lambda key: key in jobs)
    assert upload(http, "CS2352").status_code == 202
    jobs.popitem()[1].close()  # the server restarted: the work is lost
    assert upload(http).status_code == 202  # sent again to resume, course not repeated
    asyncio.run(jobs.popitem()[1])
    assert row(http)["courseCode"] == "CS2352"


def test_the_course_is_private_to_the_student(api):
    http, db, _, who = api
    lid = upload(http, "CS2352").json()["lecture"]["id"]
    assert not any(k[0] == "tutor_cache" and "courseCode" in (v or {}) for k, v in db.store.items())
    who["uid"] = "someone-else"
    assert http.put(f"/api/tutor/lectures/{lid}/course", json={"course": "CS1701"}).status_code == 404
    upload(http)  # the same file, already prepared: opens without the first student's course
    assert row(http)["courseCode"] is None
