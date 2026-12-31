/**
 * "اليوم" on the dashboard: the next lecture from the saved timetable and
 * where the student is in the term. Pure functions — the card supplies `now`.
 */

import { AR_WEEKDAYS, addDays, getCurrentTerm, weekdayIndex } from "@/lib/academic-term";
import { teachesOn } from "@/lib/teaching-days";
import { parseTimeToMinutes } from "@/lib/schedule-grid";
import type { ScheduleSlot } from "@/store/scheduleStore";
import { LOOK_AHEAD, buildAgenda, formatClock, formatMinutes, isAppointment, isOpen, nextUp, type AgendaInput, type AgendaItem, type NextUp } from "@/lib/agenda";
import { asDue, lengthInWords, missedSessions, openSessions, type Due } from "@/lib/due";
import { fitsAt, gapsIn, type Gap } from "@/lib/gaps";
import { dayKey } from "@/lib/day";
import { prayerSpans } from "@/lib/prayer-times";
import type { AbsenceStatus } from "@/lib/attendance";
import { count, formatDayShort } from "@/lib/format-date";
import { courseKey } from "@/lib/courses";

export interface NextLecture {
  slot: ScheduleSlot;
  /** 0 = today, 1 = tomorrow, … */
  dayOffset: number;
  startMin: number;
  endMin: number;
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** The lecture in progress or the next one, the first day lectures are held. */
export function nextLecture(schedule: ScheduleSlot[], now: Date): NextLecture | null {
  const nowMin = minutesOf(now);
  // in the finals this timetable is over: the next term's first day has other lectures
  const term = getCurrentTerm(now);
  if (term && now >= addDays(term.lastTeachingDay, 1) && now < addDays(term.end, 1)) return null;
  for (let offset = 0; offset < LOOK_AHEAD; offset++) {
    const dow = (now.getDay() + offset) % 7;
    if (!teachesOn(addDays(now, offset))) continue;
    const slots = schedule
      .filter((s) => weekdayIndex(String(s.day ?? "")) === dow)
      .map((slot) => {
        const startMin = parseTimeToMinutes(slot.start_time ?? "");
        const endMin = parseTimeToMinutes(slot.end_time ?? "");
        return startMin === null ? null : { slot, startMin, endMin: endMin ?? startMin + 50 };
      })
      .filter((x): x is { slot: ScheduleSlot; startMin: number; endMin: number } => x !== null)
      .sort((a, b) => a.startMin - b.startMin);
    const pick = offset === 0 ? slots.find((x) => x.endMin > nowMin) : slots[0];
    if (pick) return { ...pick, dayOffset: offset };
  }
  return null;
}

/** Lectures left today, counting the one in progress. */
export function lecturesLeftToday(schedule: ScheduleSlot[], now: Date): number {
  if (!teachesOn(now)) return 0;
  const nowMin = minutesOf(now);
  return schedule.filter((s) => {
    if (weekdayIndex(String(s.day ?? "")) !== now.getDay()) return false;
    const end = parseTimeToMinutes(s.end_time ?? "") ?? parseTimeToMinutes(s.start_time ?? "");
    return end !== null && end > nowMin;
  }).length;
}

/** "الآن" · "بعد 25 د" · "بعد ساعة و20 دقيقة" · "10:00 ص" · "بكرة 8:00 ص" · "الأحد 8:00 ص". */
export function lectureWhen(next: NextLecture, now: Date): string {
  const time = formatClock(next.slot.start_time);
  if (next.dayOffset === 0) {
    const nowMin = minutesOf(now);
    if (next.startMin <= nowMin) return "الآن";
    const diff = next.startMin - nowMin;
    if (diff < 60) return `بعد ${diff} د`;
    if (diff < 180) return `بعد ${lengthInWords(diff)}`;
    return time;
  }
  if (next.dayOffset === 1) return `بكرة ${time}`;
  const day = AR_WEEKDAYS[(now.getDay() + next.dayOffset) % 7];
  return next.dayOffset < 7 ? `${day} ${time}` : `${day} ${formatDayShort(addDays(now, next.dayOffset))}، ${time}`;
}

/** Week number of the current term (1-based), or null outside teaching weeks. */
export function termWeek(now: Date): { term: string; week: number } | null {
  const term = getCurrentTerm(now);
  if (!term) return null;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (day < term.start || day > term.lastTeachingDay) return null;
  const week = Math.floor((day.getTime() - term.start.getTime()) / (7 * 86_400_000)) + 1;
  return { term: term.term, week };
}

const some = (n: number, one: string, many: string, two: string) => (n === 1 ? one : count(n, one, many, two));

/** The day in one sentence, from what is really in it: what is left, when it ends, and what still needs an hour. */
export function dayLine(items: AgendaItem[], nowMin: number, dayOff = false, /** What stops the lectures today (academic-term.ts, pauseOn). */ pause: string | null = null): string {
  const all = items.filter((i) => i.kind !== "prayer" && !isOpen(i));
  const open = items.filter((i) => isOpen(i) && i.kind === "task" && !i.done).reduce((n, i) => n + i.end - i.start, 0);
  const review = open ? `مراجعة ${lengthInWords(open)}` : "";
  if (!all.length && review) return `ما عندك محاضرات ولا جلسات اليوم، وعليك ${review}.`;
  if (!all.length && pause) return `${pause}، ما فيه محاضرات.`;
  if (!all.length) return dayOff ? "يوم راحتك، ما فيه شي مجدول." : "يومك فاضي من المحاضرات والجلسات.";
  const undone = all.filter((i) => i.kind === "task" && !i.done && !isAppointment(i.task)).length;
  const left = all.filter((i) => Math.max(i.end, i.start + 1) > nowMin && !(i.kind === "task" && i.done));
  if (!left.length && review) return `خلصت مواعيدك اليوم، وباقي عليك ${review}${undone ? ` و${some(undone, "جلسة فاتت", "جلسات فاتت", "جلستين فاتت")}` : ""}.`;
  if (!left.length) return undone ? `خلص يومك، وباقي ${some(undone, "جلسة ما سويتها", "جلسات ما سويتها", "جلستين ما سويتهم")}.` : "خلصت يومك كامل. ارتاح.";
  const lectures = left.filter((i) => i.kind === "lecture").length;
  const sessions = left.filter((i) => i.kind === "task" && !isAppointment(i.task)).length;
  const exams = left.filter((i) => i.kind === "exam").length;
  const dates = left.length - lectures - sessions - exams;
  const parts = [
    exams ? some(exams, "اختبار", "اختبارات", "اختبارين") : "",
    lectures ? some(lectures, "محاضرة", "محاضرات", "محاضرتين") : "",
    sessions ? some(sessions, "جلسة مذاكرة", "جلسات مذاكرة", "جلستين مذاكرة") : "",
    dates ? some(dates, "موعد", "مواعيد", "موعدين") : "",
  ].filter(Boolean);
  const begun = left.length < all.length || left.some((i) => i.start <= nowMin);
  return `${begun ? "باقي لك" : "عندك اليوم"} ${parts.join(" و")}، وتخلص ${formatMinutes(Math.max(...left.map((i) => i.end)))}.${review ? ` وعليك ${review}.` : ""}`;
}

// ── what this moment is ─────────────────────────────────────────────────

type Timed = NextUp["item"];

/** What the top of «اليوم» shows: one of these, worked out from the clock. */
export type Moment =
  /** In it, until `item.end`. */
  | { kind: "now"; item: Timed }
  /** Soon, or before the day has begun. */
  | { kind: "next"; item: Timed; inMin: number; /** The lecture today's exam falls on. */ clash?: Timed }
  /** Free until `gap.end`; `fits` can be done in it, the most pressing first. */
  | { kind: "gap"; gap: Gap; prayer: string | null; fits: Due[] }
  /** Nothing more has an hour today, and there is still something to do. */
  | { kind: "left"; due: Due[] }
  /** Over, or a day with nothing in it. */
  | { kind: "over"; empty: boolean; next: NextUp | null };

/** Closer than this, what matters is the next thing and not the time before it. */
const SOON = 45;
/** This close, today's exam comes before a lecture. */
const EXAM_NEAR = 180;
const RANK: Record<Timed["kind"], number> = { exam: 0, lecture: 1, task: 2 };
/** Later than this, no new session is offered. */
const LATE = 22 * 60 + 30;

export function momentOf(now: Date, input: AgendaInput, restDay?: number): Moment {
  const minute = minutesOf(now);
  const items = buildAgenda(now, { ...input, prayers: undefined });
  const timed = items.filter((i): i is Timed => i.kind !== "prayer" && !isOpen(i) && !(i.kind === "task" && i.done));
  const ahead = timed.filter((i) => Math.max(i.end, i.start + 1) > minute);
  // an exam before a lecture, and a lecture before a session, at the same hour
  const on = ahead.filter((i) => i.start <= minute).sort((a, b) => RANK[a.kind] - RANK[b.kind])[0];
  // an exam that is near is the day's headline, over anything else in it
  const exam = ahead.find((i) => i.kind === "exam" && i.start > minute);
  if (exam && on?.kind !== "exam" && (exam.start - minute <= EXAM_NEAR || exam === ahead[0])) {
    return { kind: "next", item: exam, inMin: exam.start - minute, clash: timed.find((i) => i.kind === "lecture" && i.start < exam.end && i.end > exam.start) };
  }
  if (on) return { kind: "now", item: on };

  // what is due: today's reviews, then what was missed (not from other days on the day of rest)
  const missed = missedSessions(now, input).filter((d) => d.date === dayKey(now) || now.getDay() !== restDay);
  const due = [...openSessions(items, dayKey(now)), ...missed];
  const next = ahead[0];
  if (next) {
    const inMin = next.start - minute;
    const gap = gapsIn(items, now, minute)[0];
    const free = gap?.start === minute ? gap : null;
    const fits = free ? due.filter((d) => fitsAt(free, d.minutes) !== null) : [];
    const begun = timed[0].start <= minute || items.some((i) => i.kind === "task" && i.done);
    if (!free || inMin <= SOON || (!begun && !fits.length)) return { kind: "next", item: next, inMin };
    return { kind: "gap", gap: free, prayer: prayerSpans(now).find((p) => p.start <= minute && p.end > minute)?.name ?? null, fits };
  }
  if (due.length && minute < LATE) return { kind: "left", due };
  const own = items.filter((i) => i.kind !== "prayer");
  return { kind: "over", empty: own.length === 0, next: nextUp(now, input) };
}

/** The open or coming session of today that prepares for an exam: a review of it, or a session of its course before it begins. */
export function sessionForExam(items: AgendaItem[], examId: string, code: string, date: string): Due | null {
  const begins = items.find((i) => i.kind === "exam" && i.exam.id === examId)?.start ?? Infinity;
  const mine = items.flatMap((i) => (i.start < begins && i.kind === "task" && !i.done && !isAppointment(i.task) && (i.task.review ? i.task.review.examId === examId : code !== "" && courseKey(i.task.courseCode) === code) ? [i] : []));
  const first = mine.find((i) => i.task.review) ?? mine[0];
  return first ? asDue(first, date) : null;
}

/** What missing one more would cost, said only when it is close. */
export function absenceNote(st: Pick<AbsenceStatus, "level" | "remaining" | "total">): string | null {
  if (st.total <= 0) return null;
  if (st.level === "deprived") return "تعدّيت حد الغياب";
  if (st.remaining === 0) return "لا تغيب، ما بقى لك ولا غياب";
  if (st.remaining === 1) return "باقي لك غياب واحد بس";
  return null;
}
