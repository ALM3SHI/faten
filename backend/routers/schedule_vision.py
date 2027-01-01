"""
================================================================
UQU Schedule Vision Router
================================================================
Accepts a schedule as a PDF or a photo, hands it to the Gemini multimodal
extractor, and returns the parsed class slots.

This is the SOLE endpoint for schedule extraction now. The
previous text-based / geometric local parsers have been removed.

HTTP status codes:
    400  bad / empty / oversized file, or neither a PDF nor a photo
    502  Gemini Vision failure (quota, model unavailable, bad JSON)
    500  truly unexpected internal error
"""

import logging

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from common.log_text import one_line
from auth.dependencies import get_current_user
from services.quota import COST_SCHEDULE_VISION, paid, require_ai_credits
from services.schedule_vision import (
    MAX_PDF_BYTES,
    ScheduleVisionAIError,
    ScheduleVisionReadError,
    analyze_schedule_vision,
    validated_type,
)

logger = logging.getLogger(__name__)
# The name is only a first sieve, before any credit is spent; the service checks the bytes.
ACCEPTED_NAMES = (".pdf", ".jpg", ".jpeg", ".png", ".webp")

router = APIRouter(prefix="/api/schedule", tags=["Schedule Vision"])


@router.post("/analyze-vision")
async def analyze_schedule_vision_endpoint(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user),
) -> JSONResponse:
    """
    Parse a weekly timetable (PDF, JPG, PNG or WebP) via Gemini multimodal (Vision).

    Returns:
        {
          "schedule": [
            {
              "course_code": "CS4216",
              "course_name": "الطرق العلمية",
              "day": "الثلاثاء",
              "start_time": "08:00",
              "end_time": "08:50",
              "type": "نظري",
              "room": "1.042",   # optional
              "building": "25"    # optional
            },
            ...
          ]
        }
    """
    logger.info(
        "Schedule vision analyze: user=%s filename=%s content_type=%s",
        one_line(user_id), one_line(file.filename), one_line(file.content_type),
    )

    if not file.filename or not file.filename.lower().endswith(ACCEPTED_NAMES):
        raise HTTPException(status_code=400, detail="ارفع جدولك PDF أو صورة (JPG أو PNG أو WebP).")

    try:
        # Schedules are tiny (< 500 KB in practice). Read at most one byte
        # past the limit so an oversized upload is rejected (by the size
        # check in the service) without ever holding all of it in memory.
        data = await file.read(MAX_PDF_BYTES + 1)
    except Exception as exc:
        logger.error("Failed to read schedule upload: %s", exc, exc_info=True)
        raise HTTPException(status_code=400, detail="تعذّر قراءة محتوى الملف.")

    try:
        validated_type(data)  # a wrong file costs the student nothing
        async with paid(user_id, COST_SCHEDULE_VISION, take=require_ai_credits):
            result = await analyze_schedule_vision(data)
    except ScheduleVisionReadError as exc:
        logger.info("Schedule vision read rejected: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc))
    except ScheduleVisionAIError as exc:
        logger.warning("Schedule vision AI failed: %s", exc)
        raise HTTPException(status_code=502, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Unexpected error in /schedule/analyze-vision: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="حدث خطأ غير متوقع — حاول مرة ثانية بعد قليل.",  # details stay in the log
        )

    return JSONResponse(content=result)
