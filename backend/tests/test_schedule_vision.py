"""The timetable reader: a PDF, or a photo of the table. What a file is comes from its bytes, not its name."""

import asyncio

import pytest
from fastapi.testclient import TestClient

import main
from auth import bearer, dependencies
from routers import schedule_vision as sv_router
from services import schedule_vision as sv

AUTH = {"Authorization": "Bearer x"}
FILES = {
    "application/pdf": b"%PDF-1.7 x",
    "image/jpeg": b"\xff\xd8\xff\xe0 x",
    "image/png": b"\x89PNG\r\n\x1a\n x",
    "image/webp": b"RIFF\x10\x00\x00\x00WEBPVP8 ",
}
SLOT = {"course_code": "CS1", "course_name": "مقدمة", "day": "الاحد", "start_time": "8:00", "end_time": "08:50", "type": "محاضرة"}


@pytest.fixture
def client(monkeypatch, fake_db):
    monkeypatch.setattr(bearer.auth, "verify_id_token", lambda t: {"uid": "u1"})
    monkeypatch.setattr(dependencies, "_decode_firebase_token", lambda t: "u1")
    return TestClient(main.app)


@pytest.mark.parametrize("mime", FILES)
def test_a_pdf_or_a_photo_reaches_the_reader_as_what_it_is(monkeypatch, mime):
    sent = {}

    async def fake(**kw):
        sent.update(kw)
        return {"schedule": [SLOT]}

    monkeypatch.setattr(sv, "call_gemini", fake)
    out = asyncio.run(sv.analyze_schedule_vision(FILES[mime]))
    assert (sent["mime_type"], sent["file_data"]) == (mime, FILES[mime])
    assert [(s["day"], s["start_time"], s["type"]) for s in out["schedule"]] == [("الأحد", "08:00", "نظري")]


@pytest.mark.parametrize("data", [b"", b"GIF89a x", b"<svg xmlns='http://www.w3.org/2000/svg'/>", b"PK\x03\x04 x", b"RIFF\x10\x00\x00\x00WAVEfmt "])
def test_anything_else_is_refused_before_the_model_is_called(monkeypatch, data):
    async def never(**kw):
        raise AssertionError("the model was called")

    monkeypatch.setattr(sv, "call_gemini", never)
    with pytest.raises(sv.ScheduleVisionReadError):
        asyncio.run(sv.analyze_schedule_vision(data))


def test_the_size_limit_holds_for_photos_too(monkeypatch):
    monkeypatch.setattr(sv, "MAX_PDF_BYTES", 100)
    with pytest.raises(sv.ScheduleVisionReadError):
        asyncio.run(sv.analyze_schedule_vision(FILES["image/jpeg"] + b"x" * 100))


def test_a_wrong_name_or_a_wrong_file_costs_no_credit_and_says_what_to_send(client, monkeypatch):
    spent = []
    monkeypatch.setattr(sv_router, "require_ai_credits", lambda uid, cost: spent.append(cost))
    r = client.post("/api/schedule/analyze-vision", headers=AUTH, files={"file": ("s.heic", b"x", "image/heic")})
    assert r.status_code == 400 and spent == []
    r = client.post("/api/schedule/analyze-vision", headers=AUTH, files={"file": ("s.png", b"GIF89a", "image/png")})
    assert r.status_code == 400 and spent == [] and "JPG" in r.json()["detail"]
