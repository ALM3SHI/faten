"""
================================================================
UQU Academic Assistant — Dashboard Analytics Router
================================================================
Centralises business logic that previously lived in the React
dashboard (frontend/src/app/dashboard/page.tsx):

  • computeRequiredNextGpa  →  _compute_target_analysis
  • buildCumulativeGpaSeries →  _build_chart_series
  • adviseHourLoad          →  _advise_hour_load

Exposed at:
    POST /api/analytics/dashboard

Requires a valid Firebase ID token (HTTPBearer) — matches the auth
contract of every other migrated router in this backend.

DATA INTEGRITY GUARANTEES (do NOT remove):
  1. SINGLE SCALE — official UQU 4.00. Every value handled here
     (current_gpa, target_gpa, gradePoints, computed term/cumulative
     GPAs, required-next projection) lives on the 4.00 scale. There is
     no other scale anywhere; never reintroduce a 5.0 mapping.
  2. NO scale conversions. The chart computes
        term_gpa = Σ(gradePoints · credits) / Σ(credits)
     using the EXACT gradePoints values supplied in the payload — no
     normalisation, no offsets, no inferred rescaling.
  3. NO mock or fallback data. The function only iterates the
     `completed_courses` list received from the request. There is
     no hardcoded semester, no placeholder summer term.
  4. Courses without a real letter grade (W, IP, NP, IC, null) are
     SKIPPED — they have no gradePoints and contribute neither to
     the term nor cumulative average. A semester whose only courses
     are skipped does NOT appear in the chart.
================================================================
"""

import logging
import math
import re
from collections import OrderedDict

from fastapi import APIRouter, Depends, HTTPException


from common.log_text import one_line
from auth.bearer import verify_firebase_token
from schemas.analytics import (
    AdvisorRecommendation,
    AnalyticsRequest,
    AnalyticsResponse,
    ChartPoint,
    CourseItem,
    CurrentCourseItem,
    HighRoiCourse,
    RadarCategoryPoint,
    RadarCourseRef,
    TargetAnalysis,
)

from common.grade_scale import NON_GPA_GRADES as BASE_NON_GPA_GRADES

# Grades that DO NOT contribute to GPA (UQU registrar convention).
# Courses with any of these grades are dropped before semester aggregation.
NON_GPA_GRADES: frozenset[str] = BASE_NON_GPA_GRADES | {""}


# ──────────────────────────────────────────────────────────────────
# Course-category taxonomy — CS-specific (Sprint 3 rewrite)
# ──────────────────────────────────────────────────────────────────
# The previous taxonomy lumped every CS course into one big "البرمجة"
# bucket, which made the radar useless for picking up the difference
# between (say) a student strong in cyber but weak in AI. The buckets
# below mirror the CS-track specializations Saudi employers hire for.
#
# CATEGORIES (in Arabic, as rendered on the radar):
#   • أساسيات البرمجة                 — programming fundamentals, DS, OS
#   • هندسة البرمجيات                 — SE / requirements / design / arch
#   • الذكاء الاصطناعي   — AI / ML / data / analytics
#   • الأمن السيبراني          — cyber / security / networks / crypto
#   • الرياضيات والمنطق                — math / stats / logic / discrete
#   • الكفاءة المهنية      — internship / capstone / senior project
#   • متنوعة                          — everything else (defensive fallback)
#
# DISPATCH PRIORITY in `_categorize_course`:
#   1. Name keyword match (Arabic first, then English). Most reliable
#      signal for UQU because the registrar emits descriptive Arabic
#      titles even when codes are numeric/cryptic (e.g. "4413313 برمجة 1").
#   2. Code-prefix fallback (legacy support).
#   3. Default bucket.

# CS-track categories — exported so the frontend can theoretically render
# an "all categories" picker even when a student has zero completed
# courses in one bucket. The default fallback "متنوعة" is intentionally
# NOT in this tuple.
CS_TAXONOMY: tuple[str, ...] = (
    "أساسيات البرمجة",
    "هندسة البرمجيات",
    "الذكاء الاصطناعي",
    "الأمن السيبراني",
    "الرياضيات والمنطق",
    "الكفاءة المهنية",
)

_DEFAULT_CATEGORY = "متنوعة"
_COURSE_PREFIX_RE = re.compile(r"^([A-Za-z]+)")

# Keyword sets for name-based dispatch. Lowercased Arabic / English; we
# do a case-insensitive substring check against the lowercased course
# name. Order WITHIN each tuple doesn't matter — we short-circuit on
# first hit — but order of the dispatch BLOCKS in `_categorize_course`
# matters: most specific categories first so "تدريب تعاوني في الذكاء
# الاصطناعي" buckets as COOP, not AI.
_PROJECT_KEYWORDS: tuple[str, ...] = (
    "تدريب تعاوني", "تدريب ميداني", "مشروع تخرج", "كوب", "كووب", "تخرج",
    "coop", "co-op", "cooperative", "internship", "capstone",
    "senior project", "graduation project",
)
_CYBER_KEYWORDS: tuple[str, ...] = (
    "أمن", "سيبراني", "شبكات", "تشفير", "اختراق",
    "security", "cyber", "network", "cryptograph", "firewall",
    "ethical hacking", "penetration",
)
_AI_DATA_KEYWORDS: tuple[str, ...] = (
    "ذكاء اصطناعي", "تعلم الآلة", "تعلم آلة", "التعلم العميق",
    "علم البيانات", "تحليل البيانات", "تنقيب البيانات", "البيانات الضخمة",
    "الرؤية الحاسوبية", "معالجة اللغة",
    "artificial intelligence", "machine learning", "deep learning",
    "neural", "data science", "data mining", "data analytics", "big data",
    "computer vision", "natural language", "nlp ",
)
_SE_KEYWORDS: tuple[str, ...] = (
    "هندسة البرمجيات", "تحليل النظم", "نمذجة النظم", "متطلبات البرمجيات",
    "تصميم البرمجيات", "اختبار البرمجيات", "إدارة المشاريع البرمجية",
    "software engineering", "software design", "requirements",
    "agile", "devops", "software testing", "software architecture",
)
_PROGRAMMING_KEYWORDS: tuple[str, ...] = (
    "برمجة", "بنية البيانات", "هياكل البيانات", "خوارزميات",
    "مترجمات", "نظم تشغيل", "قواعد البيانات", "تطوير الويب", "ويب", "الجوال",
    "programming", "data structure", "algorithm", "compiler",
    "operating system", "database", "web development", "mobile",
    "object-oriented",
)
_MATH_KEYWORDS: tuple[str, ...] = (
    "رياضيات", "حساب", "تفاضل", "تكامل", "جبر", "إحصاء", "احتمالات",
    "منطق", "متقطعة", "خطي", "تحليل عددي",
    "math", "calculus", "algebra", "statistic", "probability",
    "logic", "discrete", "linear", "numerical",
)


# ──────────────────────────────────────────────────────────────────
# Skills DNA — Saudi Vision 2030 market-demand benchmarks
# ──────────────────────────────────────────────────────────────────
# Per-category target values on the UQU 4.00 scale. They reflect how
# "in demand" each CS sub-skill is for the Vision 2030 labor market.
# Recalibrated in Sprint 3 to match the new CS-specific taxonomy:
#
#   • AI / Data         = 3.90  ← top priority (national AI strategy)
#   • Cybersecurity     = 3.80  ← critical infrastructure mandate
#   • Software Eng.     = 3.70  ← every digital transformation hire
#   • Programming Fund. = 3.60  ← baseline expectation
#   • Math / Logic      = 3.50
#   • COOP / Capstone   = 3.50  ← practical experience signal
#   • Other             = 3.00  ← unspecialised fallback
#
# Tune as priorities evolve; the radar will adjust automatically.
MARKET_DEMAND_VISION2030: dict[str, float] = {
    "الذكاء الاصطناعي": 3.90,
    "الأمن السيبراني":         3.80,
    "هندسة البرمجيات":                3.70,
    "أساسيات البرمجة":                3.60,
    "الرياضيات والمنطق":              3.50,
    "الكفاءة المهنية":    3.50,
    _DEFAULT_CATEGORY:                3.00,
}




# Reliability threshold for the Skills DNA radar. A category with fewer
# than this many credit hours of completed coursework is flagged as
# unreliable (`RadarCategoryPoint.is_reliable = False`) — the frontend
# dims its spoke and excludes it from "biggest gap" callouts so we don't
# scare a student about a "weakness" inferred from 2 elective credits.
# 9 credits ≈ 3 standard 3-credit courses, which is the smallest sample
# size we'll trust for a competency claim.
_RELIABLE_CATEGORY_MIN_HOURS = 9


def _name_contains_any(name_lc: str, needles: tuple[str, ...]) -> bool:
    """Substring search across a pre-lowercased haystack. O(n·k) but the
    haystack is a single course title — tiny in practice."""
    if not name_lc:
        return False
    return any(n in name_lc for n in needles)


def _categorize_course(code: str, name: str = "") -> str:
    """Map a course to its CS-track Arabic category.

    Inspects `name` first (Arabic + English keyword sets); falls back to
    an alphabetic code-prefix heuristic when the name is missing or
    uninformative. The two-stage approach handles both UQU's modern
    PDF transcripts (descriptive titles, numeric codes) and the older
    code-only exports.
    """
    name_lc = (name or "").strip().lower()

    # ── Name-based dispatch — most specific buckets first ──
    if _name_contains_any(name_lc, _PROJECT_KEYWORDS):
        return "الكفاءة المهنية"
    if _name_contains_any(name_lc, _CYBER_KEYWORDS):
        return "الأمن السيبراني"
    if _name_contains_any(name_lc, _AI_DATA_KEYWORDS):
        return "الذكاء الاصطناعي"
    if _name_contains_any(name_lc, _SE_KEYWORDS):
        return "هندسة البرمجيات"
    if _name_contains_any(name_lc, _PROGRAMMING_KEYWORDS):
        return "أساسيات البرمجة"
    if _name_contains_any(name_lc, _MATH_KEYWORDS):
        return "الرياضيات والمنطق"

    # ── Code-prefix fallback (UQU-style alphabetic prefix) ──
    if not code:
        return _DEFAULT_CATEGORY
    m = _COURSE_PREFIX_RE.match(code)
    if not m:
        return _DEFAULT_CATEGORY
    letters = m.group(1).upper()
    if letters.startswith(("MATH", "STAT", "MA")):
        return "الرياضيات والمنطق"
    if letters.startswith(("SE", "SWE")):
        return "هندسة البرمجيات"
    if letters.startswith(("AI", "DS", "ML")):
        return "الذكاء الاصطناعي"
    if letters.startswith(("SEC", "CYB", "NET")):
        return "الأمن السيبراني"
    if letters.startswith(("COOP", "INTR")):
        return "الكفاءة المهنية"
    if letters.startswith(("CSC", "CSE", "CS", "CP")):
        # Generic CS code without a more specific name signal — bucket
        # as programming fundamentals (likeliest default at UQU).
        return "أساسيات البرمجة"
    return _DEFAULT_CATEGORY

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])

# Official UQU grading ceiling on the 4.00 scale — a required GPA above
# this is mathematically impossible regardless of remaining course load.
UQU_GPA_SCALE = 4.0


# ══════════════════════════════════════════════════════════════════
#  Endpoint
# ══════════════════════════════════════════════════════════════════


@router.post("/dashboard", response_model=AnalyticsResponse)
def dashboard_analytics(
    body: AnalyticsRequest,
    user_id: str = Depends(verify_firebase_token),
) -> AnalyticsResponse:
    """Return the three analytic blocks the dashboard renders."""
    logger.info(
        "Analytics request: user=%s courses=%d",  # no grades in the log
        one_line(user_id),
        len(body.completed_courses),
    )

    try:
        radar = _build_strengths_radar(body.completed_courses)
        chart_data = _build_chart_series(body.completed_courses)
        graded_hours = _graded_hours(body.completed_courses) or body.earned_hours
        return AnalyticsResponse(
            target_analysis=_compute_target_analysis(
                body.current_gpa,
                graded_hours,
                body.target_gpa,
                max(0, body.plan_hours - body.earned_hours) if body.plan_hours else None,
            ),
            chart_data=chart_data,
            advisor_recommendation=_advise_hour_load(body.current_gpa),
            strengths_radar=radar,
            high_roi_courses=_compute_high_roi_courses(
                body.current_courses,
                current_gpa=body.current_gpa,
                graded_hours=graded_hours,
                top_n=2,
            ),
            gpa_trend_analysis=_analyze_gpa_trend(chart_data),
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 — last-resort guard
        logger.error("Analytics unexpected failure: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="تعذّر حساب تحليلات لوحة التحكم الآن — حاول مرة ثانية بعد قليل.",  # details stay in the log
        ) from exc


# ══════════════════════════════════════════════════════════════════
#  Engines
# ══════════════════════════════════════════════════════════════════


def _graded_hours(courses: list[CourseItem]) -> int:
    """Hours the cumulative GPA is an average over: every graded attempt, failed
    and repeated ones too (the regulation's definition of the cumulative GPA,
    and services/advisor/profile.py). A row sent twice counts once."""
    rows = {(c.code, c.semester, c.grade): c.credits for c in courses if _is_gpa_bearing(c)}
    return sum(rows.values())


def _compute_target_analysis(
    current_gpa: float, graded_hours: int, target_gpa: float, remaining_hours: int | None
) -> TargetAnalysis:
    """The average the rest of the plan needs for the target.

    The same sum as requiredToGraduate() in frontend/src/lib/graduation.ts, so
    a target never gets two verdicts:

        required = (target * (graded + remaining) - gpa * graded) / remaining
    """
    remaining = remaining_hours or 0

    def verdict(status: str, required: float, message: str) -> TargetAnalysis:
        return TargetAnalysis(required=required, status=status, remaining_hours=remaining, message=message)

    if target_gpa <= 0:
        return verdict("no_target", 0.0, "حدّد معدلاً مستهدفاً ونحسب لك المطلوب.")
    if remaining_hours is None:
        return verdict("no_plan", 0.0, "أضف عدد ساعات خطتك ونحسب لك المطلوب.")

    there = graded_hours > 0 and round(current_gpa, 2) >= round(target_gpa, 2)
    if remaining <= 0:
        return verdict(
            "achieved" if there else "complete",
            round(current_gpa, 2),
            f"خلّصت ساعات خطتك بمعدل {current_gpa:.2f}.",
        )

    raw = (target_gpa * (graded_hours + remaining) - current_gpa * graded_hours) / remaining
    # rounded up: reaching the number shown is always enough
    up = math.ceil(raw * 100 - 1e-6) / 100
    if there:
        keep = max(1.0, min(target_gpa, up))
        return verdict("achieved", keep, f"وصلت لهدفك ({target_gpa:.2f}). متوسط {keep:.2f} في الباقي يحافظ عليه.")
    if raw > UQU_GPA_SCALE + 1e-9:
        return verdict("impossible", up, f"الـ{remaining} ساعة الباقية ما تكفي لهدف {target_gpa:.2f}. اختر هدفاً أقرب.")
    need = max(1.0, up)
    return verdict(
        "stretch" if raw > UQU_GPA_SCALE - 0.5 else "feasible",
        need,
        f"للوصول لهدفك {target_gpa:.2f}، تحتاج متوسط {need:.2f} في الـ{remaining} ساعة الباقية.",
    )


_YEAR_RE = re.compile(r"\d{4}")


def _extract_year_key(semester: str) -> int:
    """Earliest 4-digit year in the semester string (for chronological sort)."""
    matches = _YEAR_RE.findall(semester or "")
    if not matches:
        return 10**9  # push unparseable labels to the end
    return min(int(m) for m in matches)


def _short_semester_label(semester: str) -> str:
    """Compact Arabic label for the chart x-axis: 'الفصل الأول 1443/1444' → 'ف1 1443'."""
    year_match = _YEAR_RE.search(semester)
    year = year_match.group(0) if year_match else ""
    if "الأول" in semester:
        return f"ف1 {year}".strip()
    if "الثاني" in semester:
        return f"ف2 {year}".strip()
    if "الثالث" in semester or "الصيف" in semester:
        return f"صيف {year}".strip()
    return semester[:14]


def _is_gpa_bearing(c: CourseItem) -> bool:
    """A course counts toward GPA only if it has all three:
        • a non-empty semester label,
        • a real letter grade (not W/IP/NP/IC/null),
        • a numeric gradePoints value supplied by the frontend parser,
        • positive credits.
    Everything else is dropped — including in-progress/withdrawn courses
    that the parser might surface in `completedCourses`.
    """
    if not c.semester:
        return False
    if c.gradePoints is None:
        return False
    if c.credits <= 0:
        return False
    grade_norm = (c.grade or "").strip().upper()
    if grade_norm in NON_GPA_GRADES:
        return False
    return True


def _build_chart_series(courses: list[CourseItem]) -> list[ChartPoint]:
    """Group GPA-bearing courses by semester, sort chronologically, and
    emit the per-semester + running-cumulative GPA series.

    NO transformations of gradePoints are performed — the values returned
    here are the literal weighted mean of whatever the payload contained.
    NO synthetic semesters are injected; the output list mirrors exactly
    the set of semesters present in `courses` (minus any that became
    empty after dropping non-GPA-bearing entries).
    """
    groups: "OrderedDict[str, list[CourseItem]]" = OrderedDict()
    for c in courses:
        if not _is_gpa_bearing(c):
            continue
        groups.setdefault(c.semester, []).append(c)

    ordered = sorted(
        groups.items(),
        key=lambda kv: (_extract_year_key(kv[0]), kv[0]),
    )

    series: list[ChartPoint] = []
    cum_points = 0.0
    cum_hours = 0
    for semester, items in ordered:
        sem_points = sum((c.gradePoints or 0.0) * c.credits for c in items)
        sem_hours = sum(c.credits for c in items)
        if sem_hours == 0:
            # Defensive — should be unreachable since _is_gpa_bearing
            # already enforces credits > 0. Skip silently rather than
            # invent a 0/0 placeholder semester.
            continue
        cum_points += sem_points
        cum_hours += sem_hours
        series.append(
            ChartPoint(
                semester=_short_semester_label(semester),
                term_gpa=round(sem_points / sem_hours, 3),
                cumulative_gpa=round(cum_points / cum_hours, 3),
            )
        )
    return series


def _advise_hour_load(current_gpa: float) -> AdvisorRecommendation:
    """User-specified heuristic (≥3.5 strong, <2.75 recover, else steady)."""
    if current_gpa >= 3.5:
        return AdvisorRecommendation(
            hours="18",
            tone="strong",
            headline="أداؤك ممتاز",
            body=(
                "فكر في تسجيل 18 ساعة الترم القادم لتسريع التخرج. "
                "أنت قادر على حمل أكبر دون التضحية بالجودة."
            ),
        )
    if current_gpa < 2.75:
        return AdvisorRecommendation(
            hours="12–14",
            tone="recover",
            headline="ركّز على الجودة",
            body=(
                "ينصح بتسجيل 12–14 ساعة فقط، وزيادة وقت المذاكرة لكل مادة. "
                "الحمل الأخف الآن يعني معدل أعلى لاحقاً."
            ),
        )
    return AdvisorRecommendation(
        hours="15–16",
        tone="steady",
        headline="تقدمك ثابت",
        body=(
            "حافظ على حملك الحالي (15–16 ساعة). "
            "لو أردت رفع المعدل، فكّر في مادة أقل وزيد التركيز على الجودة."
        ),
    )


# ──────────────────────────────────────────────────────────────────
# Strengths Radar
# ──────────────────────────────────────────────────────────────────


def _build_strengths_radar(courses: list[CourseItem]) -> list[RadarCategoryPoint]:
    """Build the Skills DNA Matrix — student competency vs. Vision 2030 demand.

    For every academic category with GPA-bearing completed courses we
    emit a point on BOTH polygons of the dashboard's dual-radar:

      student_competency = Σ(gradePoints × credits) / Σ(credits)   ← weighted mean
      market_demand      = MARKET_DEMAND_VISION2030[category]
      skill_gap          = market_demand − student_competency

    Why credit-weighted student_competency? A student with an A in a
    4-credit MATH course and a C in a 1-credit lab shouldn't appear
    average — the bulk of their effort was at A level. Weighting by
    credits matches how their cumulative GPA is actually computed and
    keeps the two axes (this and `market_demand`, both 0-4) directly
    comparable.

    Categories with no GPA-bearing courses are omitted so the radar
    never renders meaningless zero spokes.
    """
    # Per-category aggregate accumulators + a parallel list of the raw
    # courses that fed each bucket — the latter is shipped to the
    # frontend so the Radar dialog can drill down to actual transcript
    # rows without a second round-trip.
    buckets: dict[str, dict[str, float | int]] = {}
    bucket_courses: dict[str, list[RadarCourseRef]] = {}
    for c in courses:
        if not _is_gpa_bearing(c):
            continue
        # Pass both code AND name so the CS-specific dispatcher can
        # disambiguate generic codes (e.g., "CS4216 ذكاء اصطناعي" routes
        # to AI/Data even though the code prefix alone would land in
        # programming fundamentals).
        category = _categorize_course(c.code, c.name)
        b = buckets.setdefault(category, {"points": 0.0, "hours": 0, "count": 0})
        contribution = (c.gradePoints or 0.0) * c.credits
        b["points"] = float(b["points"]) + contribution
        b["hours"] = int(b["hours"]) + c.credits
        b["count"] = int(b["count"]) + 1
        bucket_courses.setdefault(category, []).append(
            RadarCourseRef(
                # Prefer the Arabic title for the dialog row; fall back
                # to the code when the frontend hasn't sent a name (older
                # client builds, or rows where the parser lost the title).
                code=c.code,
                name=c.name or c.code,
                grade=c.grade,
                gradePoints=c.gradePoints,
                credits=c.credits,
                semester=c.semester,
                contribution=round(contribution, 2),
            )
        )

    out: list[RadarCategoryPoint] = []
    for category, b in buckets.items():
        hours = int(b["hours"])
        if hours <= 0:
            continue
        competency = round(float(b["points"]) / hours, 2)
        demand = MARKET_DEMAND_VISION2030.get(category, MARKET_DEMAND_VISION2030[_DEFAULT_CATEGORY])
        # Sort courses within each category by descending quality-point
        # contribution so the dialog leads with what mattered most.
        # Stable tiebreaker by code keeps the order deterministic.
        cat_courses = sorted(
            bucket_courses.get(category, []),
            key=lambda rc: (-rc.contribution, rc.code),
        )
        out.append(
            RadarCategoryPoint(
                category=category,
                student_competency=competency,
                market_demand=demand,
                skill_gap=round(demand - competency, 2),
                course_count=int(b["count"]),
                credit_hours=hours,
                # Sprint-3 reliability flag: only true once the sample
                # size justifies a competency claim. The frontend uses
                # this to dim low-confidence spokes and to exclude them
                # from the "biggest gap" callout.
                is_reliable=hours >= _RELIABLE_CATEGORY_MIN_HOURS,
                courses=cat_courses,
            )
        )
    # Display order: biggest skill gap first so the radar "leans" toward
    # the weakest spoke. Ties broken by credit mass (more established
    # categories surface first within the same gap tier).
    out.sort(key=lambda r: (-r.skill_gap, -r.credit_hours))
    return out


# ──────────────────────────────────────────────────────────────────
# High-ROI Courses
# ──────────────────────────────────────────────────────────────────


def _compute_high_roi_courses(
    current_courses: list[CurrentCourseItem],
    *,
    current_gpa: float,
    graded_hours: int,
    top_n: int = 2,
) -> list[HighRoiCourse]:
    """Rank in-progress courses by their potential lift on the cumulative GPA.

    Primary sort key: `max_point_contribution = credits × 4.0` — the
    maximum quality points the course can add to the transcript (UQU
    4.00 ceiling).

    We ALSO compute `projected_delta`: the actual jump in cumulative GPA
    if the student aces the course (scores 4.0), given their CURRENT
    graded hours and GPA. Same credits don't always mean same leverage —
    a 4-credit course matters more for a student with 30 graded hours
    than for one with 130.

    Returns top `top_n` courses; courses with zero credits are dropped.
    """
    if not current_courses:
        return []

    current_points = current_gpa * graded_hours

    ranked: list[HighRoiCourse] = []
    for c in current_courses:
        if c.credits <= 0:
            continue
        max_contribution = round(c.credits * 4.0, 2)
        # Projected GPA if this course scores 4.0:
        #   new_gpa = (current_points + credits * 4.0) / (graded_hours + credits)
        new_hours = graded_hours + c.credits
        if new_hours <= 0:
            projected_delta = 0.0
        else:
            new_gpa = (current_points + c.credits * 4.0) / new_hours
            projected_delta = max(0.0, new_gpa - current_gpa)

        # Label hints why this is a leverage course — uses Arabic so the
        # frontend can render it verbatim without translation.
        if c.credits >= 4:
            label = f"مادة ثقيلة ({c.credits} ساعات) — أكبر تأثير ممكن على المعدل."
        elif projected_delta >= 0.10:
            label = f"رفعة محتملة +{projected_delta:.2f} على معدلك التراكمي."
        else:
            label = f"تأثير معتدل (+{projected_delta:.2f}) — الإتقان مهم لكنه ليس حاسماً."

        ranked.append(
            HighRoiCourse(
                code=c.code,
                name=c.name or c.code,
                credits=c.credits,
                max_point_contribution=max_contribution,
                projected_delta=round(projected_delta, 3),
                label=label,
            )
        )

    # Sort: bigger max contribution first, then bigger projected delta
    # as a tiebreaker (same credits → the student with fewer earned
    # hours sees the bigger delta first).
    ranked.sort(key=lambda r: (-r.max_point_contribution, -r.projected_delta))
    return ranked[:top_n]


# ──────────────────────────────────────────────────────────────────
# GPA trend insight (Sprint-4 Task 4 / Bug #8)
# ──────────────────────────────────────────────────────────────────


def _analyze_gpa_trend(series: list[ChartPoint]) -> str:
    """One-sentence narrative summarising the variance of per-semester GPAs.

    Operates on the already-computed `chart_data` series (each entry
    carries `term_gpa`) so we don't re-aggregate. Thresholds:

      • range > 0.5  → "high volatility" message
      • range ≤ 0.5  → "steady" message
      • fewer than 2 semesters → empty string (no signal to summarise)

    The frontend renders the result inside a glass insight box beneath
    the cumulative-GPA chart. An empty string suppresses the box.
    """
    term_gpas = [round(p.term_gpa, 3) for p in series if p.term_gpa > 0]
    if len(term_gpas) < 2:
        return ""
    spread = max(term_gpas) - min(term_gpas)
    if spread > 0.5:
        return (
            "نلاحظ تذبذباً عالياً في أدائك الفصلي؛ استقرارك في الفصول "
            "القادمة هو مفتاح رفع المعدل."
        )
    return "أداؤك الفصلي يتسم بالاستقرار، استمر على هذا النسق."
