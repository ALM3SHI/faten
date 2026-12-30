"use client";

import { useMemo } from "react";
import { collectCourses, type Course } from "@/lib/courses";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

/** Every course the student has, from the timetable and the record together. */
export function useCourses(): Course[] {
  const schedule = useScheduleStore((s) => s.schedule);
  const registered = useTranscriptStore((s) => s.currentCourses);
  const completed = useTranscriptStore((s) => s.completedCourses);
  return useMemo(() => collectCourses(schedule, registered ?? [], completed ?? []), [schedule, registered, completed]);
}

/** The courses of this term. */
export function useCurrentCourses(): Course[] {
  const all = useCourses();
  return useMemo(() => all.filter((c) => c.current), [all]);
}
