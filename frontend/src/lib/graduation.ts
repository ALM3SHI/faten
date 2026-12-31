/**
 * Progress toward graduation from the student's own numbers:
 * plan hours (profile, editable — falls back to the transcript),
 * passed hours, and hours registered this term. Mirrors
 * backend/services/student_tools.py::graduation_progress.
 */

export interface GraduationInput {
  planHours: number | null | undefined;
  earnedHours: number | null | undefined;
  currentHours: number | null | undefined;
}

export interface GraduationProgress {
  planHours: number;
  earned: number;
  inProgress: number;
  remaining: number;
  remainingAfterTerm: number;
  percent: number;
  /** Terms needed after the current one, at 18 h (fast) … 14 h (comfortable). */
  termsLeft: { min: number; max: number };
  graduatesThisTerm: boolean;
}

const FAST_LOAD = 18;
const COMFORT_LOAD = 14;

export function graduationProgress({ planHours, earnedHours, currentHours }: GraduationInput): GraduationProgress | null {
  const plan = Number(planHours);
  const earned = Number(earnedHours);
  if (!Number.isFinite(plan) || plan <= 0 || !Number.isFinite(earned) || earned < 0) return null;
  const inProgress = Math.max(0, Number(currentHours) || 0);
  const remaining = Math.max(0, plan - earned);
  const remainingAfterTerm = Math.max(0, remaining - inProgress);
  return {
    planHours: plan,
    earned,
    inProgress,
    remaining,
    remainingAfterTerm,
    percent: Math.min(100, Math.round((earned / plan) * 100)),
    termsLeft: {
      min: Math.ceil(remainingAfterTerm / FAST_LOAD),
      max: Math.ceil(remainingAfterTerm / COMFORT_LOAD),
    },
    graduatesThisTerm: remaining > 0 && remainingAfterTerm === 0,
  };
}

export function termsLeftLabel(p: GraduationProgress): string {
  if (p.remaining === 0) return "أكملت ساعات خطتك";
  if (p.graduatesThisTerm) return "تتخرج بإذن الله بنهاية هذا الفصل";
  const { min, max } = p.termsLeft;
  const word = (n: number) => (n === 1 ? "فصل واحد" : n === 2 ? "فصلين" : `${n} فصول`);
  return min === max ? `باقي ${word(min)} بعد هذا الفصل تقريباً` : `باقي ${min}–${max} فصول بعد هذا الفصل تقريباً`;
}

/**
 * Plan hours for the whole app: the profile value (editable by the student)
 * wins, otherwise the number read from the transcript. null when unknown.
 */
export function resolvePlanHours(
  profilePlan: number | "" | null | undefined,
  transcriptPlan: number | null | undefined,
  earnedHours?: number | null,
): number | null {
  // UQU transcripts never print the plan total. Older uploads stored the
  // attempted-hours footer («Crd Hrs») as `planHours`, and the setup wizard
  // copied it to the profile — so the transcript value is never used, and a
  // profile value equal to it is that same copy, not a plan the student entered.
  void earnedHours;
  const legacy = Number(transcriptPlan);
  const fromProfile = Number(profilePlan);
  if (!Number.isFinite(fromProfile) || fromProfile <= 0) return null;
  if (Number.isFinite(legacy) && legacy > 0 && fromProfile === legacy) return null;
  return fromProfile;
}

/**
 * Highest cumulative GPA still reachable if every remaining plan hour is an
 * A+ (4.00), rounded DOWN to 2 decimals so we never promise an unreachable
 * target. `gradedHours` are the hours the GPA is an average over: failed
 * attempts count in them, though the plan does not count them as done.
 * Without plan hours there is no ceiling to compute, so 4.00.
 */
export function maxAchievableGpa({
  currentGpa,
  gradedHours,
  remainingHours,
}: {
  currentGpa: number;
  gradedHours: number;
  /** Plan hours not passed yet; null when the plan is unknown. */
  remainingHours: number | null;
}): number {
  if (gradedHours <= 0 || remainingHours === null) return 4.0;
  if (remainingHours <= 0) return Math.min(4, currentGpa);
  const raw = (currentGpa * gradedHours + remainingHours * 4.0) / (gradedHours + remainingHours);
  return Math.min(4, Math.floor(raw * 100 + 1e-6) / 100);
}

export type RequiredStatus =
  | "achieved"
  | "feasible"
  | "stretch"
  | "impossible"
  | "no_plan"
  | "no_target"
  | "complete";

export interface RequiredToGraduate {
  /** The average needed, rounded UP to 2 decimals (reaching it is always enough) and kept within 1.00–4.00. */
  value: number;
  raw: number;
  status: RequiredStatus;
}

const REQUIRED_FLOOR = 1.0;
const REQUIRED_CEILING = 4.0;

/**
 * The average the student needs over the rest of the plan to graduate with
 * `targetGpa`; once they are past it, the average that keeps it:
 *
 *   required = (target × (graded + remaining) − points) / remaining
 *
 * The one verdict on a target in the app. backend/routers/analytics.py does
 * the same sum.
 */
export function requiredToGraduate({
  targetGpa,
  gradedHours,
  points,
  remainingHours,
}: {
  targetGpa: number;
  gradedHours: number;
  points: number;
  /** Plan hours not passed yet; null when the plan is unknown. */
  remainingHours: number | null;
}): RequiredToGraduate {
  if (targetGpa <= 0) return { value: 0, raw: 0, status: "no_target" };
  if (remainingHours === null) return { value: 0, raw: 0, status: "no_plan" };
  const gpa = gradedHours > 0 ? points / gradedHours : 0;
  // two decimals, as a GPA is written: 3.748 is a 3.75
  const there = gradedHours > 0 && Math.round(gpa * 100) >= Math.round(targetGpa * 100);
  if (remainingHours <= 0) return { value: gpa, raw: gpa, status: there ? "achieved" : "complete" };
  const raw = (targetGpa * (gradedHours + remainingHours) - points) / remainingHours;
  const up = Math.ceil(raw * 100 - 1e-6) / 100;
  if (there) return { value: Math.max(REQUIRED_FLOOR, Math.min(targetGpa, up)), raw, status: "achieved" };
  const value = Math.min(REQUIRED_CEILING, Math.max(REQUIRED_FLOOR, up));
  const status: RequiredStatus =
    raw > REQUIRED_CEILING + 1e-9 ? "impossible" : raw > REQUIRED_CEILING - 0.5 ? "stretch" : "feasible";
  return { value, raw, status };
}
