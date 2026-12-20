"""Verified courses: the server reads the transcript PDF itself, reviews rest
on what it read (not on the browser-written record), one student ID per account."""

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import main
from auth import dependencies
from services import account, record_verify as V
from services import community as C
from tests.pdf_factory import make_pdf

REVIEW = {"difficulty": 3, "workload": 3, "usefulness": 4, "recommend": True, "tip": "", "semester": ""}


def transcript(student_id="441234567", codes=("CS4510", "MATH1101")):
    lines = ["Umm Al-Qura University", f"Student ID: {student_id}" if student_id else "Name: TEST"]
    lines += [f"{c} Some Course 3 3 90 A+ 15" for c in codes]
    return make_pdf([lines])


def edit_record(db, uid, codes):
    """What a student can do from the browser console: write any course."""
    db.store[("users", uid, "academic_record", "main")] = {
        "completedCourses": [{"code": c, "nameAr": f"مادة {c}"} for c in codes]}


def test_reads_codes_and_student_id():
    out = V.extract(transcript())
    assert out == {"codes": ["CS4510", "MATH1101"], "student_id": "441234567"}


@pytest.mark.parametrize("data,status", [
    (b"hello", 400),                          # not a PDF
    (make_pdf([["no course codes here"]]), 400),
    (b"%PDF-" + b"x" * (V.MAX_PDF_BYTES + 1), 413),
], ids=["not-pdf", "no-codes", "too-large"])
def test_rejects_files_that_are_not_transcripts(data, status):
    with pytest.raises(HTTPException) as e:
        V.extract(data)
    assert e.value.status_code == status


def test_editing_the_record_in_the_browser_is_not_enough(fake_db):
    edit_record(fake_db, "u1", ["CS4510"])
    assert C.get_course("u1", "CS4510")["can_review"] is False
    with pytest.raises(HTTPException) as e:
        C.upsert_review("u1", "CS4510", REVIEW)
    assert e.value.status_code == 403

    V.verify("u1", transcript())
    edit_record(fake_db, "u1", ["CS4510", "PHYS1010"])
    assert C.get_course("u1", "CS4510")["can_review"] is True
    assert C.upsert_review("u1", "CS4510", REVIEW)["count"] == 1
    with pytest.raises(HTTPException):  # added to the record, not in the transcript
        C.upsert_review("u1", "PHYS1010", REVIEW)


def test_only_codes_and_a_hash_are_kept(fake_db):
    V.verify("u1", transcript())
    stored = fake_db.store[("users", "u1", "verified_record", "main")]
    assert set(stored) == {"codes", "idHash", "fileHash", "verifiedAt"}
    assert "441234567" not in repr(fake_db.store)


def test_one_student_id_verifies_one_account(fake_db):
    V.verify("u1", transcript())
    V.verify("u1", transcript())  # re-uploading your own is fine
    with pytest.raises(HTTPException) as e:
        V.verify("u2", transcript())
    assert e.value.status_code == 409
    assert V.verify("u2", transcript(student_id="449999999"))["verified"]


def test_deleting_the_account_frees_the_student_id(fake_db):
    V.verify("u1", transcript())
    account.delete_account("u1", delete_auth_user=lambda uid: None)
    assert V.verify("u2", transcript())["verified"]


def test_endpoints(fake_db, monkeypatch):
    monkeypatch.setattr(dependencies, "_decode_firebase_token", lambda t: "u1")
    client = TestClient(main.app)
    h = {"Authorization": "Bearer x"}
    assert client.get("/api/community/verification", headers=h).json()["verified"] is False
    r = client.post("/api/community/verification", headers=h,
                    files={"file": ("t.pdf", transcript(), "application/pdf")})
    assert r.status_code == 200 and r.json()["verified"] and r.json()["count"] == 2
    assert client.post("/api/community/verification").status_code == 401
