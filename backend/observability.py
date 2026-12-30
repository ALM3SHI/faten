"""
Production plumbing: request ids, access logs, a safe 500 handler, gzip and
optional Sentry. Kept separate from main.py so it can be tested on its own.
"""

from __future__ import annotations

import logging
import os
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

logger = logging.getLogger("faten.http")

REQUEST_ID_HEADER = "X-Request-ID"
INTERNAL_ERROR_MESSAGE = "حدث خطأ غير متوقع في الخادم. حاول مرة أخرى بعد قليل."


def _clean_request_id(raw: str | None) -> str:
    """Accept a caller-supplied id only if it is short and safe to log."""
    if raw and len(raw) <= 64 and all(c.isalnum() or c in "-_" for c in raw):
        return raw
    return uuid.uuid4().hex[:16]


def install_observability(app: FastAPI) -> None:
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        rid = _clean_request_id(request.headers.get(REQUEST_ID_HEADER))
        request.state.request_id = rid
        start = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers[REQUEST_ID_HEADER] = rid
            return response
        finally:
            ms = (time.perf_counter() - start) * 1000
            # Path only — never log query strings, bodies or tokens.
            if not request.url.path.startswith("/health"):  # uptime checks would flood the log
                logger.info("%s %s %s %.0fms rid=%s", request.method, request.url.path, status, ms, rid)

    @app.exception_handler(Exception)
    async def unhandled_exception(request: Request, exc: Exception):
        rid = getattr(request.state, "request_id", None) or _clean_request_id(None)
        logger.exception("Unhandled error on %s %s rid=%s", request.method, request.url.path, rid)
        return JSONResponse(
            status_code=500,
            content={"detail": INTERNAL_ERROR_MESSAGE, "request_id": rid},
            headers={REQUEST_ID_HEADER: rid},
        )

    _init_sentry()


# What Sentry may collect. Its defaults send request bodies, AI prompts and
# replies, users and local variables; ours hold students' messages, transcripts
# and tokens. The stack trace and the route are enough to find a bug.
SENTRY_DATA_COLLECTION = {
    "user_info": False,
    "http_bodies": [],
    "http_headers": {"request": {"mode": "off"}},
    "cookies": {"mode": "off"},
    "url_query_params": {"mode": "off"},
    "gen_ai": {"inputs": False, "outputs": False},
    "mcp": {"inputs": False, "outputs": False},
    "graphql": {"document": False, "variables": False},
    "database_query_data": False,
    "queues": False,
    "stack_frame_variables": False,
}


def _init_sentry() -> None:
    """Enable Sentry only when SENTRY_DSN is set and sentry-sdk is installed."""
    dsn = os.getenv("SENTRY_DSN", "").strip()
    if not dsn:
        return
    try:
        import sentry_sdk  # type: ignore[import-not-found]
        from sentry_sdk.integrations.logging import LoggingIntegration
    except ImportError:
        logger.warning("SENTRY_DSN is set but sentry-sdk is not installed — skipping")
        return
    sentry_sdk.init(
        dsn=dsn,
        traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.05")),
        data_collection=SENTRY_DATA_COLLECTION,
        max_request_body_size="never",
        # logger.error() becomes a Sentry error; ordinary log lines are not sent
        # as logs, only kept as the trail leading to an error.
        integrations=[LoggingIntegration(event_level=logging.ERROR, level=None)],
        # Browser reports are messages from one place in the code: with a stack
        # trace attached, Sentry would group them all as a single issue.
        attach_stacktrace=False,
        environment=os.getenv("APP_ENV", "production"),
    )
    logger.info("Sentry enabled")
