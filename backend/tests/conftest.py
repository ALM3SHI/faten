"""
Shared test setup.

Tests run without network access, API keys or a real Firebase project:
  • settings come from the environment variables set below;
  • Firestore is replaced by the in-memory FakeFirestore;
  • Firestore transactions run inline (the fake has no server to retry).
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

os.environ.setdefault("AI_PROVIDER", "gemini")
os.environ.setdefault("GEMINI_API_KEY", "test-key")
os.environ.setdefault("CRON_SECRET", "")
os.environ.setdefault("ENABLE_INTERNAL_SCHEDULER", "false")
# The shared AI budget is tested on its own (test_ai_gate.py); elsewhere it
# must never make a test wait.
os.environ.setdefault("AI_MAX_PER_MINUTE", "0")
os.environ.setdefault("AI_MAX_CONCURRENT", "0")
os.environ.setdefault("AI_MAX_PER_DAY", "0")
# No background lesson prefetch / photo lookup (it would reach the network);
# test_tutor_visuals.py drives that code directly.
os.environ.setdefault("COURSE_BACKGROUND", "false")
# No search by meaning (it would reach the embedding API): the tutor falls back
# to matching words. test_tutor_retrieval.py turns it on with a fake model.
os.environ.setdefault("GEMINI_EMBED_MODEL", "")
# Never the real Firebase project, even on a machine that has
# backend/serviceAccountKey.json or credentials in backend/.env: a code path
# that misses the in-memory fake fails loudly instead of reading or deleting
# real data. (Environment variables win over backend/.env.)
os.environ["FIREBASE_CREDENTIALS_JSON"] = ""
os.environ["FIREBASE_CREDENTIALS_PATH"] = str(BACKEND / "tests" / "no-real-firebase-in-tests.json")


@pytest.fixture(autouse=True)
def _fresh_ai_gate(monkeypatch):
    from services import model_health
    from services.ai_gate import gate
    from services.tutor import ai

    gate.reset()
    # which models are "busy" starts empty, and the tutor's retry waits take no time
    model_health.reset()
    monkeypatch.setattr(ai, "RETRY_WAITS", (0.0, 0.0))
    yield
    gate.reset()
    model_health.reset()


# ── In-memory Firestore ──────────────────────────────────────────
class _Snap:
    def __init__(self, path, data, store=None):
        self.id = path[-1]
        self.reference = _Doc(store, path) if store is not None else None
        self._data = None if data is None else dict(data)
        self.exists = data is not None

    def to_dict(self):
        return None if self._data is None else dict(self._data)


class _Doc:
    def __init__(self, store, path):
        self._store, self.path, self.id = store, path, path[-1]

    def get(self, transaction=None):
        return _Snap(self.path, self._store.get(self.path), self._store)

    @property
    def parent(self):
        return _Col(self._store, self.path[:-1])

    def set(self, data, merge=False):
        if merge and self.path in self._store:
            self._store[self.path].update(data)
        else:
            self._store[self.path] = dict(data)

    def update(self, data):
        self._store[self.path].update(data)

    def delete(self):
        self._store.pop(self.path, None)

    def collection(self, name):
        return _Col(self._store, self.path + (name,))


class _Col:
    def __init__(self, store, path, order=None, desc=False, limit=None):
        self._store, self.path = store, path
        self._order, self._desc, self._limit = order, desc, limit

    def document(self, doc_id):
        return _Doc(self._store, self.path + (doc_id,))

    def order_by(self, field, direction=None):
        return _Col(self._store, self.path, field, str(direction).upper().startswith("DESC"), self._limit)

    def limit(self, n):
        return _Col(self._store, self.path, self._order, self._desc, n)

    def stream(self):
        snaps = [
            _Snap(p, d, self._store) for p, d in self._store.items()
            if len(p) == len(self.path) + 1 and p[:-1] == self.path
            and all(d.get(f) == v if op == "==" else (d.get(f) is not None and d.get(f) >= v) for f, op, v in getattr(self, "_filters", []))
        ]
        if self._order:
            snaps.sort(key=lambda s: (s._data or {}).get(self._order) or 0, reverse=self._desc)
        return snaps[: self._limit] if self._limit else snaps

    get = stream

    def list_documents(self):
        """Like Firestore: every document id under this collection, including
        "missing" parents that hold only subcollections (stream() skips those)."""
        n = len(self.path)
        ids = {p[n] for p in self._store if len(p) > n and p[:n] == self.path}
        return [_Doc(self._store, self.path + (i,)) for i in sorted(ids)]

    @property
    def parent(self):
        return _Doc(self._store, self.path[:-1])

    def where(self, field=None, op=None, value=None, *, filter=None):  # noqa: A002 — Firestore's own name
        if filter is not None:
            field, op, value = filter.field_path, filter.op_string, filter.value
        assert op in ("==", ">=")
        col = _Col(self._store, self.path, self._order, self._desc, self._limit)
        col._filters = [*getattr(self, "_filters", []), (field, op, value)]
        return col

    def add(self, data):
        doc = _Doc(self._store, self.path + (f"auto{len(self._store)}",))
        doc.set(data)
        return None, doc


class _Tx:
    def set(self, ref, data):
        ref.set(data)

    def update(self, ref, data):
        ref.update(data)

    def delete(self, ref):
        ref.delete()


class FakeFirestore:
    def __init__(self):
        self.store: dict[tuple, dict] = {}

    def collection(self, name):
        return _Col(self.store, (name,))

    def transaction(self):
        return _Tx()

    def collection_group(self, name):
        group = _Col(self.store, (name,))
        group.stream = group.get = lambda: [_Snap(p, d, self.store) for p, d in self.store.items() if len(p) % 2 == 0 and p[-2] == name]
        return group

    def recursive_delete(self, ref):
        doomed = [p for p in self.store if p[: len(ref.path)] == ref.path]
        for p in doomed:
            del self.store[p]
        return len(doomed)


@pytest.fixture
def fake_db(monkeypatch):
    """Patch every module that reaches Firestore through get_db()."""
    from google.cloud import firestore

    db = FakeFirestore()
    monkeypatch.setattr(firestore, "transactional", lambda fn: fn)
    import db.firestore as dbmod
    monkeypatch.setattr(dbmod, "get_db", lambda: db)
    for mod in ("services.quota", "services.community", "services.record_verify", "services.account"):
        module = __import__(mod, fromlist=["get_db"])
        monkeypatch.setattr(module, "get_db", lambda: db)
    return db


@pytest.fixture
def settings(monkeypatch):
    """Mutable view over the cached Settings for one test."""
    from config import get_settings

    get_settings.cache_clear()
    s = get_settings()
    yield s
    get_settings.cache_clear()


def give_courses(db: FakeFirestore, uid: str, codes: list[str]) -> None:
    """Seed a student's academic record with completed courses, as the
    server read them in the student's transcript (verified)."""
    db.store[("users", uid, "academic_record", "main")] = {
        "completedCourses": [{"code": c, "nameAr": f"مادة {c}"} for c in codes]
    }
    db.store[("users", uid, "verified_record", "main")] = {"codes": sorted(c.replace(" ", "").upper() for c in codes)}


@pytest.fixture
def seed():
    return SimpleNamespace(courses=give_courses)
