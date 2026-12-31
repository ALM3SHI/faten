"use client";

/** Starting and finishing a study session, weekly or before an exam. */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { isAppointment, type MovedTask } from "@/lib/agenda";
import { courseKey } from "@/lib/courses";
import { dayKey } from "@/lib/day";
import type { Due } from "@/lib/due";
import type { Place } from "@/lib/gaps";
import { parseReviewKey } from "@/lib/review-key";
import type { LectureSummary } from "@/lib/tutor";
import { useExamsStore } from "@/store/examsStore";
import { feel } from "@/store/fennecStore";
import { isDatedEvent, isKeyDone, taskKey, usePlanStore, type PlanTask } from "@/store/planStore";
import { usePomodoroStore } from "@/store/pomodoroStore";

/** Tick a session done, or not done again. */
export function toggleSession(key: string): void {
  const review = parseReviewKey(key);
  if (review) useExamsStore.getState().toggleReview(review.examId, review.date, review.minutes);
  else usePlanStore.getState().toggleTaskDone(key);
  if (isSessionDone(key)) feel("proud", { ms: 1900, words: "كفو عليك!" });
}

function isSessionDone(key: string): boolean {
  const review = parseReviewKey(key);
  return review
    ? !!useExamsStore.getState().exams.find((e) => e.id === review.examId)?.studied?.[review.date]
    : isKeyDone(usePlanStore.getState().completed, key);
}

/**
 * Give a session another hour. A review keeps its day and its hour is saved
 * with the exam; a weekly session gets a dated copy for this week only, so
 * next week it is back at its own time. Returns the way back.
 */
export function placeSession({ task, key }: Due, { date, start }: Place): () => void {
  const time = `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
  const day = dayKey(date);
  const review = parseReviewKey(key);
  if (review) {
    const exams = useExamsStore.getState;
    const before = exams().exams.find((e) => e.id === review.examId)?.placed ?? {};
    exams().updateExam(review.examId, { placed: { ...before, [review.date]: time } });
    return () => exams().updateExam(review.examId, { placed: before });
  }
  const plan = usePlanStore.getState;
  const moved: MovedTask = { ...task, suggestedDay: AR_WEEKDAYS[date.getDay()], suggestedTime: time, targetDate: day, taskType: "study", movedFrom: (task as MovedTask).movedFrom ?? key };
  const now = taskKey(moved);
  if (isDatedEvent(task) && !isAppointment(task)) {
    plan().updateTask(taskKey(task), moved);
    return () => plan().updateTask(now, task);
  }
  plan().addTask(moved);
  return () => plan().removeTask(now);
}

/** Finished by the timer or from the lesson: done stays done. */
export function finishSession(key: string): void {
  if (!isSessionDone(key)) toggleSession(key);
}

/**
 * The lecture a session on this course should open: one with a review due,
 * then one already begun, then the first not begun, then the last studied.
 */
export function pickLecture(lectures: LectureSummary[], course: string): LectureSummary | null {
  const key = courseKey(course);
  const mine = key ? lectures.filter((l) => courseKey(l.courseCode) === key) : [];
  const open = mine.filter((l) => l.phase !== "done");
  return (
    mine.find((l) => l.reviewDue > 0) ??
    open.find((l) => l.phase !== "overview") ??
    open[open.length - 1] ?? // the list is newest first: begin with the earliest uploaded
    mine[0] ??
    null
  );
}

/** The free server may be asleep: don't hold a student who wants to start. */
const WAIT_MS = 6000;

async function lectureFor(course: string): Promise<LectureSummary | null> {
  if (!courseKey(course)) return null;
  const found = import("@/lib/tutor").then((m) => m.listStudy()).then(
    (d) => pickLecture(d.lectures, course),
    () => null,
  );
  return Promise.race([found, new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
}

/** «ابدأ»: opens the course's lecture, or the focus timer when it has none. */
export function useStartSession(): { start: (task: PlanTask, key: string) => Promise<void>; opening: boolean } {
  const router = useRouter();
  const startTask = usePomodoroStore((s) => s.startTaskFromPlan);
  const [opening, setOpening] = useState(false);
  const start = async (task: PlanTask, key: string) => {
    if (opening) return;
    setOpening(true);
    try {
      const lecture = await lectureFor(task.courseCode);
      startTask(task, key, lecture?.id);
      router.push(lecture ? `/tutor?lecture=${encodeURIComponent(lecture.id)}${lecture.reviewDue > 0 ? "&review=1" : ""}` : "/pomodoro");
    } finally {
      setOpening(false);
    }
  };
  return { start, opening };
}
