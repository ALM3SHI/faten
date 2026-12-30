"""
Find (and only on request, delete) instructor reviews whose author's account
no longer exists. Accounts deleted before account deletion learned to remove
instructor_reviews left theirs behind.

    cd backend
    python scripts/cleanup_orphan_reviews.py                      # dry run: reads only
    python scripts/cleanup_orphan_reviews.py --apply --expect 7   # deletes, if still exactly 7

A review is an orphan only when Firebase Auth answers that its uid does not
exist. A lookup that fails for any other reason marks it "unknown", and
unknown reviews are never deleted. --apply refuses to run unless --expect
matches the number of orphans found in that same run, so nothing changes
between the dry run you approved and the deletion. Prints no uids.

Needs the same Firebase credentials as the server (backend/.env or
serviceAccountKey.json).
"""

from __future__ import annotations

import argparse
import hashlib
import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

AUTH_BATCH = 100  # firebase_admin.auth.get_users accepts at most 100 identifiers


@dataclass
class Scan:
    total: int = 0
    orphans: list = field(default_factory=list)      # document references
    no_uid: int = 0                                  # reviews without a uid: left alone
    unknown: int = 0                                 # auth lookup failed: left alone
    by_course: Counter = field(default_factory=Counter)
    orphan_users: set = field(default_factory=set)


def _short(uid: str) -> str:
    return hashlib.sha256(uid.encode()).hexdigest()[:8]


def missing_uids_from_auth(uids: Iterable[str]) -> tuple[set[str], set[str]]:
    """(missing, unknown) according to Firebase Auth."""
    from firebase_admin import auth

    uids = sorted(set(uids))
    missing: set[str] = set()
    unknown: set[str] = set()
    for i in range(0, len(uids), AUTH_BATCH):
        chunk = uids[i:i + AUTH_BATCH]
        try:
            result = auth.get_users([auth.UidIdentifier(u) for u in chunk])
        except Exception:  # network, quota, malformed uid…: never guess
            unknown.update(chunk)
            continue
        missing.update(ident.uid for ident in result.not_found)
    return missing, unknown


def scan(db, lookup: Callable[[Iterable[str]], tuple[set[str], set[str]]] | None = None) -> Scan:
    lookup = lookup or missing_uids_from_auth
    s = Scan()
    rows = []
    # The {CODE} parent documents are never written, so stream() would skip them.
    for course in db.collection("instructor_reviews").list_documents():
        for snap in course.collection("reviews").stream():
            s.total += 1
            uid = (snap.to_dict() or {}).get("uid")
            if not isinstance(uid, str) or not uid:
                s.no_uid += 1
                continue
            rows.append((course.id, uid, snap.reference))
    missing, unknown = lookup(uid for _, uid, _ in rows)
    for code, uid, ref in rows:
        if uid in unknown:
            s.unknown += 1
        elif uid in missing:
            s.orphans.append(ref)
            s.by_course[code] += 1
            s.orphan_users.add(_short(uid))
    return s


def report(s: Scan) -> str:
    lines = [
        f"Instructor reviews scanned:      {s.total}",
        f"Orphans (author account gone):   {len(s.orphans)} from {len(s.orphan_users)} deleted account(s)",
        f"Without a uid (left alone):      {s.no_uid}",
        f"Account lookup failed (left alone): {s.unknown}",
    ]
    if s.by_course:
        lines.append("By course:")
        lines += [f"  {code}: {n}" for code, n in sorted(s.by_course.items())]
    return "\n".join(lines)


def delete(s: Scan) -> int:
    for ref in s.orphans:
        ref.delete()
    return len(s.orphans)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--apply", action="store_true", help="delete the orphans (default: dry run)")
    ap.add_argument("--expect", type=int, help="with --apply: the orphan count from the approved dry run")
    args = ap.parse_args(argv)
    if args.apply and args.expect is None:
        ap.error("--apply needs --expect N (the orphan count from the dry run you approved)")

    from db.firestore import get_db, init_firestore
    init_firestore()
    s = scan(get_db())
    print(report(s))

    if not args.apply:
        print("\nDry run: nothing was changed.")
        return 0
    if len(s.orphans) != args.expect:
        print(f"\nStopped: found {len(s.orphans)} orphans, expected {args.expect}. Nothing was deleted.")
        return 2
    print(f"\nDeleted {delete(s)} orphaned review(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
