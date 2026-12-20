"""Uploads: an oversized file is refused before it is held whole in memory,
and before any AI credit is spent on it. CORS: only Faten's own sites by default."""

import pytest
from fastapi.testclient import TestClient

import main
from auth import bearer, dependencies
from config import Settings
from routers import schedule_vision as sv_router
from routers import stt as stt_router

AUTH = {"Authorization": "Bearer x"}


@pytest.fixture
def client(monkeypatch, fake_db):
    monkeypatch.setattr(bearer.auth, "verify_id_token", lambda t: {"uid": "u1"})
    monkeypatch.setattr(dependencies, "_decode_firebase_token", lambda t: "u1")
    return TestClient(main.app)


def _spy_credits(monkeypatch, module):
    spent = []
    monkeypatch.setattr(module, "require_ai_credits", lambda uid, cost: spent.append(cost))
    return spent


def test_oversized_audio_is_refused_without_spending_credits(client, settings, monkeypatch):
    settings.GROQ_API_KEY = "k"
    monkeypatch.setattr(stt_router, "MAX_AUDIO_BYTES", 1000)
    spent = _spy_credits(monkeypatch, stt_router)
    r = client.post("/api/stt/transcribe", headers=AUTH,
                    files={"audio": ("a.webm", b"x" * 5000, "audio/webm")})
    assert r.status_code == 413
    assert spent == []


def test_schedule_upload_reads_at_most_one_byte_past_the_limit(client, monkeypatch):
    monkeypatch.setattr(sv_router, "MAX_PDF_BYTES", 1000)
    _spy_credits(monkeypatch, sv_router)
    seen = []

    async def fake_analyze(data):
        seen.append(len(data))
        return {"schedule": []}

    monkeypatch.setattr(sv_router, "analyze_schedule_vision", fake_analyze)
    r = client.post("/api/schedule/analyze-vision", headers=AUTH,
                    files={"file": ("s.pdf", b"%PDF-" + b"x" * 5000, "application/pdf")})
    assert r.status_code == 200
    assert seen == [1001]  # the service's own size check then refuses it


def test_cors_default_is_not_every_website(monkeypatch):
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    origins = Settings(_env_file=None).ALLOWED_ORIGINS.split(",")
    assert "*" not in origins
    assert "http://localhost:3000" in origins
    assert "https://fatenai.web.app" in origins


def test_an_unexpected_failure_does_not_reveal_its_exception_type(client, monkeypatch):
    _spy_credits(monkeypatch, sv_router)

    async def boom(data):
        raise KeyError("slots")

    monkeypatch.setattr(sv_router, "analyze_schedule_vision", boom)
    r = client.post("/api/schedule/analyze-vision", headers=AUTH,
                    files={"file": ("s.pdf", b"%PDF-1.4 x", "application/pdf")})
    assert r.status_code == 500
    assert "KeyError" not in r.text and "slots" not in r.text
    assert "حاول مرة ثانية" in r.json()["detail"]
