"""scripts/cleanup_orphan_reviews.py: dry run by default, deletes only what Auth says is gone."""

import importlib.util
import sys
from pathlib import Path

import pytest

_spec = importlib.util.spec_from_file_location(
    "cleanup_orphan_reviews", Path(__file__).resolve().parent.parent / "scripts" / "cleanup_orphan_reviews.py")
cleanup = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = cleanup  # dataclasses look the module up
_spec.loader.exec_module(cleanup)

R = ("instructor_reviews",)


def _seed(db):
    db.store[R + ("CS4510", "reviews", "a")] = {"uid": "gone1", "instructor": "أحمد"}
    db.store[R + ("MATH1101", "reviews", "b")] = {"uid": "gone1", "instructor": "سارة"}
    db.store[R + ("CS4510", "reviews", "c")] = {"uid": "alive", "instructor": "أحمد"}
    db.store[R + ("CS4510", "reviews", "d")] = {"uid": "flaky", "instructor": "أحمد"}
    db.store[R + ("CS4510", "reviews", "e")] = {"instructor": "أحمد"}  # no uid


def _lookup(uids):
    uids = set(uids)
    return {u for u in uids if u.startswith("gone")}, {u for u in uids if u == "flaky"}


def test_scan_finds_only_reviews_whose_account_is_gone(fake_db):
    _seed(fake_db)
    s = cleanup.scan(fake_db, _lookup)
    assert s.total == 5 and len(s.orphans) == 2 and s.no_uid == 1 and s.unknown == 1
    assert dict(s.by_course) == {"CS4510": 1, "MATH1101": 1}
    text = cleanup.report(s)
    assert "gone1" not in text and "alive" not in text  # no uids printed


def test_delete_removes_orphans_and_nothing_else(fake_db):
    _seed(fake_db)
    assert cleanup.delete(cleanup.scan(fake_db, _lookup)) == 2
    left = {p[-1] for p in fake_db.store if p[0] == "instructor_reviews"}
    assert left == {"c", "d", "e"}


@pytest.fixture
def run(fake_db, monkeypatch):
    import db.firestore as dbmod
    monkeypatch.setattr(dbmod, "init_firestore", lambda: None)
    monkeypatch.setattr(cleanup, "missing_uids_from_auth", _lookup)
    _seed(fake_db)
    return lambda *argv: cleanup.main(list(argv))


def test_default_is_a_dry_run(run, fake_db, capsys):
    assert run() == 0
    assert "Dry run" in capsys.readouterr().out
    assert sum(p[0] == "instructor_reviews" for p in fake_db.store) == 5


def test_apply_needs_matching_expect(run, fake_db, capsys):
    with pytest.raises(SystemExit):
        run("--apply")
    assert run("--apply", "--expect", "3") == 2
    assert sum(p[0] == "instructor_reviews" for p in fake_db.store) == 5
    assert run("--apply", "--expect", "2") == 0
    assert sum(p[0] == "instructor_reviews" for p in fake_db.store) == 3


def test_auth_failure_marks_everything_unknown(monkeypatch):
    from firebase_admin import auth

    def boom(_):
        raise RuntimeError("network")
    monkeypatch.setattr(auth, "get_users", boom)
    missing, unknown = cleanup.missing_uids_from_auth(["a", "b"])
    assert missing == set() and unknown == {"a", "b"}
