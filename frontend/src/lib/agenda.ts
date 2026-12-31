/**
 * «وقتي» — one agenda for the day that merges what used to live on five
 * pages: lectures (timetable), study sessions (plan), exams, and prayer
 * times as light dividers. Pure functions; the page supplies the data.
 */

import { AR_WEEKDAYS } from "@/lib/academic-term";
import { teachesOn } from "@/lib/teaching-days";
import { formatDayShort } from "@/lib/format-date";
import { parseTimeToMinutes } from "@/lib/schedule-grid";
import { dayKey, type Exam } from "@/lib/exams";
import type { PrayerTime } from "@/lib/prayer-times";
import type { Review } from "@/lib/study-plan";
import { doneKey, isDatedEvent, isTaskDone, weekOf, type PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

export type AgendaItem =
  | { kind: "lecture"; start: number; end: number; slot: ScheduleSlot }
  /** `open`: it is for this day but at no hour yet; `start` is only a time that suits it. */
  | { kind: "task"; start: number; end: number; task: PlanTask; key: string; done: boolean; open?: boolean }
  | { kind: "exam"; start: number; end: number; exam: Exam }
  | { kind: "prayer"; start: number; end: number; name: string; time: string };

export interface AgendaInput {
  schedule: ScheduleSlot[];
  tasks: PlanTask[];
  completed: string[];
  exams: Exam[];
  /** Reviews before exams, by date (lib/study-plan.ts): study sessions like the weekly ones. */
  reviews?: ReadonlyMap<string, Review[]>;
  /** Prayer times for this date; only those inside the day's busy span are shown. */
  prayers?: PrayerTime[];
}

/**
 * A weekly session put in another hour of its week: a dated copy that names
 * the one it stands for (`movedFrom`, its key in that week).
 */
export type MovedTask = PlanTask & { movedFrom?: string };

/** Something with a date that is not study: a deadline, a quiz. A moved session has a date too, and is still a session. */
export const isAppointment = (t: PlanTask) => isDatedEvent(t) && t.taskType !== "study";

/** Sunday → Saturday of the week that contains `now` (local midnight). */
export function weekDates(now: Date): Date[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

const ORDER: Record<AgendaItem["kind"], number> = { exam: 0, lecture: 1, task: 2, prayer: 3 };

/** Keys of the weekly sessions that stand somewhere else in their week. */
export function movedKeys(tasks: MovedTask[]): Set<string> {
  return new Set(tasks.flatMap((t) => (t.movedFrom ? [t.movedFrom] : [])));
}

/** Everything on one date, in time order, with prayer dividers in between; what has no hour comes last. */
export function buildAgenda(date: Date, input: AgendaInput): AgendaItem[] {
  const weekday = AR_WEEKDAYS[date.getDay()];
  const key = dayKey(date);
  const done = new Set(input.completed);
  const week = weekOf(date);
  const items: AgendaItem[] = [];
  const moved = movedKeys(input.tasks);

  for (const slot of teachesOn(date) ? input.schedule : []) {
    if (String(slot.day ?? "").trim() !== weekday) continue;
    const start = parseTimeToMinutes(slot.start_time ?? "");
    if (start === null) continue;
    const end = parseTimeToMinutes(slot.end_time ?? "") ?? start + 50;
    items.push({ kind: "lecture", start, end, slot });
  }

  for (const task of input.tasks) {
    const onThisDay = isDatedEvent(task) ? task.targetDate === key : task.suggestedDay === weekday;
    if (!onThisDay) continue;
    const start = parseTimeToMinutes(task.suggestedTime ?? "");
    if (start === null) continue;
    const k = doneKey(task, week);
    if (moved.has(k)) continue;
    items.push({ kind: "task", start, end: start + (task.durationMinutes || 0), task, key: k, done: isTaskDone(done, task, week) });
  }

  for (const r of input.reviews?.get(key) ?? []) {
    items.push({ kind: "task", start: r.start, end: r.start + r.minutes, task: r.task, key: r.key, done: r.done, ...(r.placed || r.done ? {} : { open: true }) });
  }

  for (const exam of input.exams) {
    if (exam.done || exam.date !== key) continue;
    const start = parseTimeToMinutes(exam.time ?? "") ?? 8 * 60;
    items.push({ kind: "exam", start, end: start + (exam.duration_minutes || 0), exam });
  }

  items.sort(inOrder);
  if (items.length === 0 || !input.prayers?.length) return items;

  // Prayers only where they break up the day: after the first thing starts
  // and before the last thing ends.
  const timed = items.filter((i) => !isOpen(i));
  if (timed.length === 0) return items;
  const first = timed[0].start;
  const last = Math.max(...timed.map((i) => i.end));
  for (const p of input.prayers) {
    const m = parseTimeToMinutes(p.time);
    if (m === null || m <= first || m >= last) continue;
    items.push({ kind: "prayer", start: m, end: m, name: p.name, time: p.time });
  }
  return items.sort(inOrder);
}

/** A session for this day that has no hour yet. */
export const isOpen = (i: AgendaItem) => i.kind === "task" && Boolean(i.open);
const inOrder = (a: AgendaItem, b: AgendaItem) => Number(isOpen(a)) - Number(isOpen(b)) || a.start - b.start || ORDER[a.kind] - ORDER[b.kind];

/** "13:05" → "1:05 م" · "09:00" → "9:00 ص". */
export function formatClock(time: string): string {
  const m = parseTimeToMinutes(time);
  if (m === null) return time;
  const h = Math.floor(m / 60);
  const min = String(m % 60).padStart(2, "0");
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${h < 12 ? "ص" : "م"}`;
}

/** Minutes since midnight → "1:05 م". */
export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60) % 24;
  return formatClock(`${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
}

/** Days looked through for the next thing: the longest break of a year fits in it. */
export const LOOK_AHEAD = 35;

export interface NextUp {
  item: Exclude<AgendaItem, { kind: "prayer" }>;
  /** 0 = today, 1 = tomorrow, … */
  dayOffset: number;
  date: Date;
  /** Already started (today only). */
  now: boolean;
}

/**
 * «التالي» — the thing in progress or the next one: a lecture, a study
 * session not yet done, an exam or an appointment, looking far enough
 * ahead to see past a break. Done sessions, prayer dividers and what has no hour are skipped.
 */
export function nextUp(now: Date, input: AgendaInput): NextUp | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let offset = 0; offset < LOOK_AHEAD; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const items = buildAgenda(date, { ...input, prayers: undefined });
    for (const it of items) {
      if (it.kind === "prayer") continue;
      if (it.kind === "task" && (it.done || it.open)) continue;
      const end = Math.max(it.end, it.start + 1);
      if (offset === 0 && end <= nowMin) continue;
      return { item: it, dayOffset: offset, date, now: offset === 0 && it.start <= nowMin };
    }
  }
  return null;
}

/** "بكرة 8:00 ص" · "الأحد 8:00 ص" · "الأحد 29 نوفمبر، 8:00 ص", for what is not today. */
export function nextUpWhen(n: NextUp): string {
  const time = formatMinutes(n.item.start);
  if (n.dayOffset === 1) return `بكرة ${time}`;
  const day = AR_WEEKDAYS[n.date.getDay()];
  return n.dayOffset < 7 ? `${day} ${time}` : `${day} ${formatDayShort(n.date)}، ${time}`;
}
