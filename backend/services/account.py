"""
Full account deletion (PDPL right to erasure).

Removes, in order:
  1. the student's course reviews (through delete_review so averages stay right),
     their instructor reviews, and the student-ID binding of their verified record
  2. everything under users/{uid} (profile, record, schedule, plan, chats,
     attendance, memory, notifications, …)
  3. ai_usage/{uid} and the student's reply ratings in `feedback`
  4. the Firebase Auth user (last, so a failure above can be retried)
"""

from __future__ import annotations

import logging
from typing import Callable

from common.log_text import one_line
from db.firestore import get_db

logger = logging.getLogger(__name__)


def _delete_tree(db, ref) -> int:
    """Delete a document and all its subcollections. Returns docs deleted."""
    recursive = getattr(db, "recursive_delete", None)
    if recursive is not None:
        return recursive(ref) or 0
    count = 0
    for col in ref.collections():
        for doc in col.stream():
            count += _delete_tree(db, doc.reference)
    ref.delete()
    return count + 1


def _delete_instructor_reviews(db, uid: str) -> int:
    """instructor_reviews/{CODE}/reviews/{rid} carry the reviewer's uid. The
    {CODE} documents are never written (only their subcollection), so they
    are found with list_documents(), which stream() would skip."""
    count = 0
    for course in db.collection("instructor_reviews").list_documents():
        for snap in course.collection("reviews").where("uid", "==", uid).stream():
            snap.reference.delete()
            count += 1
    return count


def delete_account(uid: str, delete_auth_user: Callable[[str], None] | None = None) -> dict:
    from services.community import delete_review, review_id

    db = get_db()
    reviews = 0
    for agg in db.collection("course_reviews").stream():
        code = agg.id
        if agg.reference.collection("reviews").document(review_id(uid, code)).get().exists:
            delete_review(uid, code)
            reviews += 1

    instructor_reviews = _delete_instructor_reviews(db, uid)

    from services.record_verify import forget
    forget(uid)  # frees the student ID for a new account
    docs = _delete_tree(db, db.collection("users").document(uid))
    db.collection("ai_usage").document(uid).delete()
    feedback = 0
    for snap in db.collection("feedback").where("uid", "==", uid).stream():
        snap.reference.delete()
        feedback += 1

    if delete_auth_user is None:
        from firebase_admin import auth as fb_auth
        delete_auth_user = fb_auth.delete_user
    try:
        delete_auth_user(uid)
    except Exception as exc:  # user already gone is fine
        if "not found" not in str(exc).lower() and "USER_NOT_FOUND" not in str(exc):
            raise
    logger.info("[account] deleted uid=%s docs=%d reviews=%d instructor_reviews=%d feedback=%d",
                one_line(uid), docs, reviews, instructor_reviews, feedback)
    return {"success": True, "reviews_deleted": reviews, "instructor_reviews_deleted": instructor_reviews,
            "feedback_deleted": feedback}
