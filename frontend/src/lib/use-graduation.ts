"use client";

import { useMemo } from "react";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { graduationProgress, resolvePlanHours, type GraduationProgress } from "@/lib/graduation";
import { standingOf, termsOf, type Standing, type TermPoint } from "@/lib/reach";
import { buildCreditsResolver } from "@/lib/transcript-utils";

/** Plan hours from the profile, falling back to the transcript (null if unknown). */
export function usePlanHours(): number | null {
  const profilePlan = useProfileStore((s) => s.basic.totalPlanHours);
  const transcriptPlan = useTranscriptStore((s) => s.planHours);
  const earned = useTranscriptStore((s) => s.earnedHours);
  return resolvePlanHours(profilePlan, transcriptPlan, earned);
}

/** Hours registered this term. The file often leaves them out of a course not graded yet. */
function useTermHours(): number {
  const completed = useTranscriptStore((s) => s.completedCourses);
  const current = useTranscriptStore((s) => s.currentCourses);
  return useMemo(() => {
    const credits = buildCreditsResolver(completed);
    return (current ?? []).reduce((n, c) => n + credits(Number(c.creditHours) || 0, c.code), 0);
  }, [completed, current]);
}

/** The student's progress toward graduation, from the shared stores. */
export function useGraduationProgress(): GraduationProgress | null {
  const planHours = usePlanHours();
  const earned = useTranscriptStore((s) => s.earnedHours);
  const currentHours = useTermHours();
  return graduationProgress({ planHours, earnedHours: earned, currentHours });
}

/** Where the student stands and how they got there: the one source of every GPA sum on the pages. */
export function useStanding(): { standing: Standing; terms: TermPoint[] } {
  const planHours = usePlanHours();
  const termHours = useTermHours();
  const courses = useTranscriptStore((s) => s.completedCourses);
  const earnedHours = useTranscriptStore((s) => s.earnedHours);
  const recordGpa = useTranscriptStore((s) => s.gpa);
  const typedGpa = useProfileStore((s) => s.goals.currentGpa);
  return useMemo(() => {
    const standing = standingOf({ gpa: recordGpa ?? typedGpa, courses, earnedHours, planHours, termHours });
    return { standing, terms: termsOf(courses, standing) };
  }, [recordGpa, typedGpa, courses, earnedHours, planHours, termHours]);
}
