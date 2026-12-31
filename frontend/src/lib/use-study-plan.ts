"use client";

import { useMemo } from "react";
import { useNow } from "@/lib/use-now";
import { useCourses } from "@/lib/use-courses";
import { dayKey } from "@/lib/exams";
import { buildStudyPlanView, type StudyPlanView } from "@/lib/study-plan";
import { DEFAULT_COURSE_CREDITS } from "@/lib/transcript-utils";
import { useExamsStore } from "@/store/examsStore";
import { usePlanStore } from "@/store/planStore";
import { useProfileStore } from "@/store/profileStore";
import { useScheduleStore } from "@/store/scheduleStore";

/** 0 = Sunday. */
export const DAY_OFF_INDEX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

/** Minutes a day for study: the student's choice, saved with their preferences. */
export function useDailyMinutes(): number {
  const chosen = useProfileStore((s) => s.preferences.dailyStudyMinutes);
  const before = useExamsStore((s) => s.dailyMinutes); // chosen on this device before it was saved to the account
  return chosen ?? before;
}

/** The one study plan (lib/study-plan.ts) over the student's own data. */
export function useStudyPlan(): StudyPlanView {
  const exams = useExamsStore((s) => s.exams);
  const oldTicks = useExamsStore((s) => s.studyDone);
  const plan = usePlanStore((s) => s.plan);
  const schedule = useScheduleStore((s) => s.schedule);
  const energyPeak = useProfileStore((s) => s.preferences.energyPeak);
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  const courses = useCourses();
  const dailyMinutes = useDailyMinutes();
  const now = useNow() ?? new Date();
  const today = dayKey(now);
  const nowMin = now.getHours() * 60 + Math.floor(now.getMinutes() / 15) * 15; // in quarters, so the plan is not redrawn every minute
  return useMemo(
    () =>
      buildStudyPlanView({
        exams,
        tasks: plan?.tasks ?? [],
        schedule,
        courses,
        today,
        nowMin,
        dailyMinutes,
        creditsOf: () => DEFAULT_COURSE_CREDITS,
        energyPeak,
        restDay: DAY_OFF_INDEX[dayOff],
        oldTicks,
      }),
    [exams, plan, schedule, courses, today, nowMin, dailyMinutes, energyPeak, dayOff, oldTicks],
  );
}

/** What «اليوم» and «وقتي» draw their days from. */
export function useAgendaInput() {
  const schedule = useScheduleStore((s) => s.schedule);
  const plan = usePlanStore((s) => s.plan);
  const completed = usePlanStore((s) => s.completed);
  const exams = useExamsStore((s) => s.exams);
  const { reviews } = useStudyPlan();
  return useMemo(() => ({ schedule, tasks: plan?.tasks ?? [], completed, exams, reviews }), [schedule, plan, completed, exams, reviews]);
}
