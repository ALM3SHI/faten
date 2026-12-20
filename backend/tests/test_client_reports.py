"""Browser reports: JS errors and CSP violations become anonymous counters,
capped and rate-limited; the admin dashboard lists them; /health/ready."""

import json

import pytest
from fastapi.testclient import TestClient

import main
from services import client_reports as R


@pytest.fixture(autouse=True)
def _fresh(monkeypatch, fake_db):
    monkeypatch.setattr(R, "get_db", lambda: fake_db)
    R.limiter.reset()
    yield
    R.limiter.reset()


@pytest.fixture
def client():
    return TestClient(main.app)


def _post(client, path, body, content_type="text/plain", ip="1.1.1.1"):
    data = body if isinstance(body, (bytes, str)) else json.dumps(body)
    return client.post(path, content=data, headers={"Content-Type": content_type, "cf-connecting-ip": ip})


ERR = {"kind": "error", "message": "Cannot read properties of undefined (reading 'x') at 12345",
       "source": "https://fatenai.web.app/_next/static/chunks/app.js?v=9", "line": 42,
       "stack": "TypeError ... omar@test.local", "path": "https://fatenai.web.app/gpa/?token=secret#x"}


def test_the_same_bug_from_many_students_is_one_counter(client, fake_db):
    for ip in ("1.1.1.1", "2.2.2.2", "3.3.3.3"):
        assert _post(client, "/api/reports/client-error", ERR, ip=ip).status_code == 204
    docs = [v for k, v in fake_db.store.items() if k[0] == "client_errors"]
    assert len(docs) == 1 and docs[0]["count"] == 3
    d = docs[0]
    assert d["path"] == "/gpa/" and d["source"] == "/_next/static/chunks/app.js"  # no query, no fragment
    assert "12345" not in d["message"] and "[email]" in d["stack"]
    assert "secret" not in repr(fake_db.store) and "omar@test.local" not in repr(fake_db.store)


def test_csp_reports_in_both_browser_formats(client, fake_db):
    old_style = {"csp-report": {"document-uri": "https://fatenai.web.app/chat/?q=1", "effective-directive": "script-src-elem",
                                "blocked-uri": "https://evil.example/x.js?a=b"}}
    new_style = [{"type": "csp-violation", "body": {"documentURL": "https://fatenai.web.app/chat/",
                                                     "effectiveDirective": "script-src-elem",
                                                     "blockedURL": "https://evil.example/y.js"}}]
    ext = {"csp-report": {"effective-directive": "script-src", "blocked-uri": "chrome-extension://abc/x.js"}}
    assert _post(client, "/api/reports/csp", old_style, "application/csp-report").status_code == 204
    assert _post(client, "/api/reports/csp", new_style, "application/reports+json").status_code == 204
    assert _post(client, "/api/reports/csp", ext, "application/csp-report").status_code == 204
    docs = [v for k, v in fake_db.store.items() if k[0] == "csp_reports"]
    assert len(docs) == 1  # same directive + blocked host; the extension is ignored
    assert docs[0] == {**docs[0], "directive": "script-src-elem", "blocked": "https://evil.example",
                       "document": "/chat/", "count": 2}


def test_junk_oversized_and_floods_write_nothing_more(client, fake_db):
    assert _post(client, "/api/reports/client-error", "not json").status_code == 204
    assert _post(client, "/api/reports/client-error", {"message": ""}).status_code == 204
    big = {**ERR, "stack": "x" * (R.MAX_BODY_BYTES + 10)}
    assert _post(client, "/api/reports/client-error", big).status_code == 204
    assert not any(k[0] == "client_errors" for k in fake_db.store)
    for _ in range(R.PER_IP_PER_MINUTE + 5):
        _post(client, "/api/reports/client-error", ERR, ip="9.9.9.9")
    count = next(v for k, v in fake_db.store.items() if k[0] == "client_errors")["count"]
    assert count == R.PER_IP_PER_MINUTE


def test_rate_limiter_window_and_global_cap():
    lim = R.RateLimiter(per_key=2, total=3, window=60)
    assert lim.allow("a", 0) and lim.allow("a", 1) and not lim.allow("a", 2)
    assert lim.allow("b", 3) and not lim.allow("c", 4)  # global cap of 3 reached
    assert lim.allow("a", 70)  # the window moved on


def test_admin_overview_lists_them(fake_db):
    import datetime as dt
    from services import admin

    fake_db.store[("client_errors", "f1")] = {"message": "boom", "count": 4, "lastSeen": "2026-12-20T01:00:00"}
    fake_db.store[("csp_reports", "c1")] = {"directive": "img-src", "count": 1, "lastSeen": "2026-12-19T01:00:00"}
    out = admin.overview(fake_db, dt.date(2026, 12, 20))
    assert out["client_errors"][0]["message"] == "boom" and out["csp_reports"][0]["directive"] == "img-src"


def test_health_ready(client, monkeypatch, fake_db):
    import db.firestore as dbmod

    monkeypatch.setattr(dbmod, "get_db", lambda: fake_db)
    r = client.get("/health/ready")
    assert r.status_code == 200 and r.json()["status"] == "ready"

    def down():
        raise RuntimeError("no network")

    monkeypatch.setattr(dbmod, "get_db", down)
    assert client.get("/health/ready").status_code == 503
