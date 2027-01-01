"""The scheduled jobs: the morning reminders and the ones before a lecture.

Started by routers/cron.py (an outside scheduler) or by the server's own (main.py)."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from db.firestore import get_db

logger = logging.getLogger(__name__)


async def daily_notifications_cron() -> None:
    """08:00 Riyadh: what a student must not miss, to the phones that asked for it."""
    await push_daily_reminders()


RIYADH = timezone(timedelta(hours=3))


async def push_daily_reminders(db=None) -> int:
    return await asyncio.to_thread(_push_daily, db)


def _push_daily(db=None) -> int:
    """Morning push: upcoming exams and absence limits (services/push.py)."""
    from services import push

    db = db or get_db()
    today = datetime.now(RIYADH).date()
    sent = 0
    for uid in push.users_with_devices(db):
        try:
            sent += push.send_to_user(db, uid, push.daily_items(db, uid, today))
        except Exception as err:
            logger.error("[cron] push for %s failed: %s", uid, err)
    logger.info("[cron] Daily push reminders sent: %d", sent)
    return sent


async def lecture_reminders_cron(db=None, now: datetime | None = None) -> int:
    return await asyncio.to_thread(_push_lectures, db, now)


def _push_lectures(db=None, now: datetime | None = None) -> int:
    """Every ~30 min in the day: 'محاضرة بعد ساعة' for students with push on."""
    from services import push

    db = db or get_db()
    now = now or datetime.now(RIYADH)
    sent = 0
    for uid in push.users_with_devices(db):
        try:
            sent += push.send_to_user(db, uid, push.lecture_items(db, uid, now))
        except Exception as err:
            logger.error("[cron] lecture push for %s failed: %s", uid, err)
    logger.info("[cron] Lecture reminders sent: %d", sent)
    return sent
