"""Request ids, safe 500s and gzip from observability.py."""

import json
import os
import subprocess
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

import main
from observability import INTERNAL_ERROR_MESSAGE, REQUEST_ID_HEADER, install_observability


def _app():
    app = FastAPI()
    install_observability(app)

    @app.get("/boom")
    async def boom():
        raise RuntimeError("secret internal detail")

    @app.get("/big")
    async def big():
        return {"data": "x" * 5000}

    return app


def test_every_response_has_a_request_id():
    r = TestClient(main.app).get("/health")
    assert len(r.headers[REQUEST_ID_HEADER]) >= 8


def test_caller_request_id_is_kept_when_safe():
    r = TestClient(main.app).get("/health", headers={REQUEST_ID_HEADER: "abc-123"})
    assert r.headers[REQUEST_ID_HEADER] == "abc-123"


def test_unsafe_request_id_is_replaced():
    r = TestClient(main.app).get("/health", headers={REQUEST_ID_HEADER: "bad id\nwith newline"[:20]})
    assert r.headers[REQUEST_ID_HEADER] != "bad id\nwith newline"[:20]


def test_unhandled_error_returns_arabic_json_without_leaking():
    client = TestClient(_app(), raise_server_exceptions=False)
    r = client.get("/boom")
    assert r.status_code == 500
    body = r.json()
    assert body["detail"] == INTERNAL_ERROR_MESSAGE
    assert "secret" not in r.text
    assert body["request_id"] == r.headers[REQUEST_ID_HEADER]


def test_large_responses_are_gzipped():
    r = TestClient(_app()).get("/big", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"



# Sentry patches libraries for the whole process, so it gets one of its own.
# Envelopes are collected in memory: nothing leaves the machine.
_SENTRY_SCRIPT = """
import json, logging
import sentry_sdk
from sentry_sdk.transport import Transport

sent = []
class Memory(Transport):
    def capture_envelope(self, envelope):
        sent.append(envelope.serialize().decode("utf-8", "replace"))
        for item in envelope.items:
            if item.get_event():
                events.append(item.get_event())
events = []
real_init = sentry_sdk.init
sentry_sdk.init = lambda **kw: real_init(transport=Memory, **kw)

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from observability import install_observability
from services.client_reports import _to_sentry

app = FastAPI()
install_observability(app)

@app.post("/boom")
async def boom(request: Request):
    message = (await request.json())["message"]
    raise RuntimeError("it broke")

@app.get("/handled")
async def handled():
    logging.getLogger("faten.test").error("handled failure")
    return {}

client = TestClient(app, raise_server_exceptions=False)
status = client.post("/boom?q=QUERYSECRET", json={"message": "BODYSECRET"},
                     headers={"Authorization": "Bearer HEADERSECRET", "X-Forwarded-For": "203.0.113.7"},
                     cookies={"c": "COOKIESECRET"}).status_code
client.get("/handled")
_to_sentry("[browser] report", {"page": "/time/"})
sentry_sdk.flush()
print(json.dumps({"status": status, "sent": "".join(sent), "events": [
    {"type": (e.get("exception") or {"values": [{}]})["values"][-1].get("type"),
     "message": e.get("message") or (e.get("logentry") or {}).get("message"),
     "threads": "threads" in e} for e in events]}))
"""


def test_sentry_reports_errors_without_student_data():
    backend = Path(__file__).resolve().parent.parent
    env = {**os.environ, "SENTRY_DSN": "http://key@127.0.0.1:9/1", "SENTRY_TRACES_SAMPLE_RATE": "1",
           "PYTHONPATH": str(backend), "PYTHONIOENCODING": "utf-8"}
    run = subprocess.run([sys.executable, "-c", _SENTRY_SCRIPT], cwd=backend, env=env,
                         capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert run.returncode == 0, run.stderr[-2000:]
    out = json.loads(run.stdout.strip().splitlines()[-1])

    assert out["status"] == 500
    # The crash once, the logged error, and the browser report without a stack.
    assert [e["type"] for e in out["events"]].count("RuntimeError") == 1
    messages = [e["message"] for e in out["events"]]
    assert "handled failure" in messages and "[browser] report" in messages
    assert not any(e["threads"] for e in out["events"])
    for secret in ("BODYSECRET", "QUERYSECRET", "HEADERSECRET", "COOKIESECRET", "203.0.113.7"):
        assert secret not in out["sent"], secret
