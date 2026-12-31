"""
================================================================
Browser reports — JavaScript errors and CSP violations
================================================================
  POST /api/reports/client-error   sent by the site when a page throws
  POST /api/reports/csp            the browser's own CSP violation reports

No sign-in: errors happen before login too, and browsers send CSP reports
without credentials. Bodies are capped, rate-limited per IP and for the whole
server, and reduced to anonymous counters (services/client_reports.py).
Always 204, so a report never shows up as an error in the student's console.
================================================================
"""

import asyncio

from fastapi import APIRouter, Request, Response

from services import client_reports as reports

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _client_ip(request: Request) -> str:
    # Render sits behind Cloudflare; the first forwarded hop is the browser.
    for header in ("cf-connecting-ip", "x-forwarded-for"):
        value = request.headers.get(header)
        if value:
            return value.split(",")[0].strip()[:64]
    return request.client.host if request.client else "?"


async def _read(request: Request) -> object | None:
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > reports.MAX_BODY_BYTES:
        return None
    if not reports.limiter.allow(_client_ip(request)):
        return None
    raw = b""
    async for chunk in request.stream():  # the length is only what the sender says
        raw += chunk
        if len(raw) > reports.MAX_BODY_BYTES:
            return None
    return reports.parse_body(raw)


@router.post("/client-error", status_code=204)
async def client_error(request: Request) -> Response:
    # The site sends text/plain (navigator.sendBeacon needs no CORS preflight
    # then); the body is still JSON.
    body = await _read(request)
    if body is not None:
        await asyncio.to_thread(reports.record_client_error, body)
    return Response(status_code=204)


@router.post("/csp", status_code=204)
async def csp(request: Request) -> Response:
    body = await _read(request)
    if body is not None:
        await asyncio.to_thread(reports.record_csp_report, body)
    return Response(status_code=204)
