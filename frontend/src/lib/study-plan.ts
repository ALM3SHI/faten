/**
 * One study plan. The weekly sessions (planStore) are the frame; the reviews
 * before each exam are worked out here, take the time the week leaves, and
 * get a free hour on their day. «اليوم», «وقتي», the exams page and a
 * course's page all read this same result.
 *
 * Reviews are never stored: change an exam, the week or the daily time and
 * they move by themselves. Only what was done is kept, on the exam
 * (`Exam.studied`). Pure functions — lib/use-study-plan.ts supplies the data.
 */

import { AR_WEEKDAYS } from "@/lib/academic-term";
import { teachesOn } from "@/lib/teaching-days";
import { courseKey, courseOfExam, type Course } from "@/lib/courses";
import { buildStudyPlan, dayKey, daysBetween, parseDay, whenLabel, type Exam, type ExamStudyPlan, type StudySession } from "@/lib/exams";
import { reviewKey } from "@/lib/review-key";
import { parseTimeToMinutes } from "@/lib/schedule-grid";
import { DAY_END, DAY_START, type Span } from "@/lib/gaps";
import { movedKeys } from "@/lib/agenda";
import { prayerSpans } from "@/lib/prayer-times";
import { doneKey, isDatedEvent, weekOf, type PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

export interface Review {
  /** What «تم» and the timer pass back: lib/study-session.ts reads it. */
  key: string;
  date: string;
  examId: string;
  code: string;
  name: string;
  minutes: number;
  /** Minutes after midnight: the hour the student gave it, else one that suits it. */
  start: number;
  /** The student gave it that hour, and it is not over without it. */
  placed: boolean;
  done: boolean;
  finalReview: boolean;
  /** The same shape as a weekly session, so every list shows it the same way. */
  task: PlanTask;
}

export interface WeeklyForExam {
  examId: string;
  task: PlanTask;
}

export interface StudyPlanView {
  exams: ExamStudyPlan;
  reviews: ReadonlyMap<string, Review[]>;
  /** Weekly sessions that count for an exam ahead, on a date. */
  weeklyFor: (date: string) => WeeklyForExam[];
}

export interface StudyPlanInput {
  exams: Exam[];
  tasks: PlanTask[];
  schedule: ScheduleSlot[];
  courses: Course[];
  today: string;
  /** Minutes after midnight: a review not done yet today moves to a time still ahead. */
  nowMin?: number;
  dailyMinutes: number;
  /** Default hours when a course's are not known. */
  creditsOf?: (exam: Exam) => number | undefined;
  energyPeak?: string;
  /** 0 = Sunday. */
  restDay?: number;
  /** Ticks made before they were saved with the exam (`${date}|${examId}`). */
  oldTicks?: Record<string, true>;
}

const GAP = 10;
const PEAK_START: Record<string, number> = { morning: 9 * 60, afternoon: 16 * 60, night: 20 * 60 };

/** The first free time of this length from `from` on, then earlier in the day (not before `earliest`); a shorter gap when none is long enough. */
export function freeStart(minutes: number, busy: Span[], from: number, earliest = DAY_START): number | null {
  const free = (t: number, len: number) => t + len <= DAY_END && busy.every(([s, e]) => t + len + GAP <= s || t >= e + GAP);
  const starts: number[] = [];
  for (let t = Math.max(from, earliest); t < DAY_END; t += 15) starts.push(t);
  for (let t = earliest; t < from; t += 15) starts.push(t);
  for (let len = minutes; len >= 30; len -= 15) {
    const t = starts.find((x) => free(x, len));
    if (t !== undefined) return t;
  }
  return null;
}

export function buildStudyPlanView(input: StudyPlanInput): StudyPlanView {
  const { tasks, today } = input;
  const courseOf = new Map(input.exams.map((e) => [e.id, courseOfExam(e, input.courses)]));
  const keyOf = (e: Exam) => courseOf.get(e.id)?.key || courseKey(e.course_code);
  const exams = input.exams.map((e) => (input.oldTicks?.[`${today}|${e.id}`] && !e.studied?.[today] ? { ...e, studied: { ...e.studied, [today]: 60 } } : e));
  const ahead = exams.filter((e) => !e.done && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const weekly = tasks.filter((t) => !isDatedEvent(t));
  const weeklyOn = (date: string) => weekly.filter((t) => (t.suggestedDay ?? "").trim() === AR_WEEKDAYS[parseDay(date).getDay()]);
  /** The nearest exam a weekly session prepares for. */
  const examOf = (t: PlanTask, date: string) => ahead.find((e) => e.date > date && keyOf(e) !== "" && keyOf(e) === courseKey(t.courseCode)) ?? null;

  const plan = buildStudyPlan(exams, today, {
    dailyMinutes: input.dailyMinutes,
    creditsOf: (e) => courseOf.get(e.id)?.credits ?? input.creditsOf?.(e),
    restDay: input.restDay,
    fixedOn: (date) => weeklyOn(date).map((t) => ({ examId: examOf(t, date)?.id ?? null, minutes: t.durationMinutes || 0 })),
  });

  const byDate = new Map<string, StudySession[]>();
  for (const d of plan.days) if (d.sessions.length) byDate.set(d.date, d.sessions);
  // what was done on earlier days stays on them, also for exams already over
  for (const e of exams) {
    for (const [date, minutes] of Object.entries(e.studied ?? {})) {
      if (date >= today && ahead.includes(e)) continue;
      byDate.set(date, [...(byDate.get(date) ?? []), { date, examId: e.id, subject: e.subject, minutes, finalReview: false, done: true }]);
    }
  }

  const from = PEAK_START[input.energyPeak ?? ""] ?? PEAK_START.afternoon;
  const reviews = new Map<string, Review[]>();
  for (const [date, sessions] of byDate) {
    const busy = busyOn(date, input);
    // an hour given to it that is over without it is no longer its hour: it is open again
    const given = (s: StudySession) => {
      const start = parseTimeToMinutes(exams.find((e) => e.id === s.examId)?.placed?.[date] ?? "");
      return start !== null && (s.done || date !== today || start + s.minutes > (input.nowMin ?? 0)) ? start : null;
    };
    for (const s of sessions) {
      const start = given(s);
      if (start !== null) busy.push([start, start + s.minutes]);
    }
    reviews.set(
      date,
      sessions.map((s) => {
        const exam = exams.find((e) => e.id === s.examId)!;
        const placed = given(s);
        if (placed !== null) return toReview(s, placed, true, exam, courseOf.get(s.examId) ?? null);
        const now = date === today && !s.done ? Math.ceil((input.nowMin ?? 0) / 15) * 15 : 0;
        const start = freeStart(s.minutes, busy, from, Math.max(DAY_START, now)) ?? freeStart(s.minutes, busy, from) ?? from;
        busy.push([start, start + s.minutes]);
        return toReview(s, start, false, exam, courseOf.get(s.examId) ?? null);
      }),
    );
  }

  return {
    exams: plan,
    reviews,
    weeklyFor: (date) =>
      weeklyOn(date).flatMap((task) => {
        const exam = examOf(task, date);
        return exam ? [{ examId: exam.id, task }] : [];
      }),
  };
}

function busyOn(date: string, { schedule, tasks, exams }: StudyPlanInput): Span[] {
  const weekday = AR_WEEKDAYS[parseDay(date).getDay()];
  const spans: Span[] = [];
  const push = (from: string | null | undefined, minutes: number) => {
    const start = parseTimeToMinutes(from ?? "");
    if (start !== null) spans.push([start, start + minutes]);
  };
  for (const s of teachesOn(parseDay(date)) ? schedule : []) {
    if (String(s.day ?? "").trim() !== weekday) continue;
    const start = parseTimeToMinutes(s.start_time ?? "");
    const end = parseTimeToMinutes(s.end_time ?? "");
    if (start !== null) spans.push([start, end ?? start + 50]);
  }
  const moved = movedKeys(tasks);
  const week = weekOf(parseDay(date));
  for (const t of tasks) if (isDatedEvent(t) ? t.targetDate === date : (t.suggestedDay ?? "").trim() === weekday && !moved.has(doneKey(t, week))) push(t.suggestedTime, t.durationMinutes || 0);
  for (const e of exams) if (!e.done && e.date === date) push(e.time, e.duration_minutes);
  // the minutes kept for a prayer already have the way back in them
  for (const p of prayerSpans(parseDay(date))) spans.push([p.start, p.end - GAP]);
  return spans;
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function toReview(s: StudySession, start: number, placed: boolean, exam: Exam, course: Course | null): Review {
  const code = exam.course_code ?? course?.code ?? "";
  const name = course?.name ?? exam.subject;
  const days = daysBetween(s.date, exam.date);
  return {
    key: reviewKey(s.date, s.examId, s.minutes),
    date: s.date,
    examId: s.examId,
    code,
    name,
    minutes: s.minutes,
    start,
    placed,
    done: s.done,
    finalReview: s.finalReview,
    task: {
      title: `${s.finalReview ? "مراجعة نهائية" : "مراجعة للاختبار"}: ${exam.subject}`,
      courseCode: code,
      courseName: name,
      durationMinutes: s.minutes,
      suggestedDay: AR_WEEKDAYS[parseDay(s.date).getDay()],
      suggestedTime: clock(start),
      priority: days <= 2 ? "high" : "medium",
      reason: s.finalReview
        ? "اختبارك بكرة، فخلّ آخر مراجعة اليوم."
        : `اختبارها ${whenLabel(days)} من هذا اليوم. وزّعنا المراجعة على الوقت اللي يتركه أسبوعك، ولو فاتك يوم نعيد توزيعها على الأيام الباقية.`,
      review: { examId: s.examId, date: s.date },
    },
  };
}

/** The reviews of the seven days given, in order. */
export function reviewsOf(reviews: ReadonlyMap<string, Review[]>, days: Date[]): Review[] {
  return days.flatMap((d) => reviews.get(dayKey(d)) ?? []);
}
