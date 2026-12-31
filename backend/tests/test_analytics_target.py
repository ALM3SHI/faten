"""The verdict on a target GPA: one sum for the whole app.

The same cases are in frontend/src/lib/__tests__/reach.test.ts.
"""

import pytest

from routers.analytics import _compute_target_analysis, _graded_hours
from schemas.analytics import CourseItem


@pytest.mark.parametrize(
    ("gpa", "target", "status", "required"),
    [
        (3.62, 3.75, "stretch", 3.81),  # no single term does it, the plan does
        (2.5, 3.0, "feasible", 3.23),
        (2.0, 3.0, "feasible", 3.46),
        (2.0, 3.75, "impossible", 4.54),
        (3.9, 3.75, "achieved", 3.69),  # what keeps it
        (3.75, 3.75, "achieved", 3.75),
    ],
)
def test_the_whole_plan_is_what_counts(gpa, target, status, required):
    r = _compute_target_analysis(gpa, 41, target, 91)
    assert (r.status, r.required, r.remaining_hours) == (status, required, 91)


def test_what_is_missing_is_said_not_guessed():
    assert _compute_target_analysis(3.0, 41, 0, 91).status == "no_target"
    assert _compute_target_analysis(3.0, 41, 3.5, None).status == "no_plan"
    assert _compute_target_analysis(3.0, 132, 3.5, 0).status == "complete"
    assert _compute_target_analysis(0, 0, 3.5, 132).required == 3.5


def test_failed_and_repeated_attempts_are_in_the_average():
    def row(code, grade, points, term):
        return CourseItem(code=code, name=code, credits=3, grade=grade, gradePoints=points, semester=term)

    rows = [row("CS1", "F", 0.0, "1446-1"), row("CS1", "B", 3.0, "1446-2"), row("CS2", "W", None, "1446-2")]
    assert _graded_hours(rows) == 6
    assert _graded_hours([*rows, rows[1]]) == 6  # read twice from the file, not two attempts


class _Doc:
    def __init__(self, data):
        self.data, self.exists = data, data is not None

    def to_dict(self):
        return self.data


def _ask(monkeypatch, record, profile, **args):
    """The chat's tool on a stored student."""
    import asyncio
    from types import SimpleNamespace

    from agent.tools import gpa

    monkeypatch.setattr(gpa, "load_academic_record", lambda _ref: record)
    ref = SimpleNamespace(get=lambda: _Doc({"profile": profile}))
    return asyncio.run(gpa._predict_gpa_pathway(SimpleNamespace(user_ref=ref), args))


def _record(points, hours, **more):
    return {"completedCourses": [{"code": "X", "grade": "", "gradePoints": points, "creditHours": hours, "semester": "1446"}], **more}


def test_the_chat_gives_the_same_verdict(monkeypatch):
    now = [{"nameAr": "شبكات", "creditHours": 3}]
    r = _ask(monkeypatch, _record(3.62, 41, currentCourses=now), {"totalPlanHours": 132, "targetGpa": 3.75})
    # one term cannot do it; that is not «impossible»
    assert (r["status"], r["required_average_for_the_rest"], r["best_gpa_after_this_term"]) == ("stretch", "3.81", "3.64")
    assert r["course_targets"][0]["needed_grade"] == "A+"  # an A (3.75) would fall short
    far = _ask(monkeypatch, _record(2.0, 41), {"totalPlanHours": 132}, target_gpa=3.75)
    assert (far["status"], far["highest_reachable_gpa"]) == ("impossible", "3.37")


def test_the_chat_asks_for_what_it_does_not_know(monkeypatch):
    assert _ask(monkeypatch, _record(3.0, 41), {"targetGpa": 3.5})["status"] == "no_plan"
    assert _ask(monkeypatch, _record(3.0, 41), {"totalPlanHours": 132})["status"] == "no_target"


def test_the_chat_counts_a_failed_course(monkeypatch):
    rows = [{"grade": "F", "creditHours": 3}, {"grade": "B", "creditHours": 3}, {"grade": "W", "creditHours": 3}]
    r = _ask(monkeypatch, {"completedCourses": rows, "earnedHours": 3}, {"totalPlanHours": 132, "targetGpa": 3.0})
    assert (r["current_gpa"], r["remaining_plan_hours"]) == ("1.50", 129)
