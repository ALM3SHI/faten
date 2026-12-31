/**
 * «خطة المذاكرة» — the week as numbers and as blocks on a clock: how loaded
 * each day is, where its free time is, and how the study time is shared
 * between the courses. Pure functions over the same agenda «وقتي» uses
 * (lib/agenda.ts).
 */

import { buildAgenda, isAppointment, movedKeys, type AgendaInput, type AgendaItem } from "@/lib/agenda";
import { courseKey } from "@/lib/courses";
import { parseDay } from "@/lib/day";
import { doneKey, isDatedEvent, isTaskDone, weekOf, type PlanTask } from "@/store/planStore";

export interface DayLoad {
  /** Minutes in lectures that day. */
  lectureMin: number;
  /** Study sessions in time order, for the stacked column. */
  sessions: { key: string; code: string; min: number; done: boolean }[];
  studyMin: number;
  doneMin: number;
}

/** Lecture and study minutes for one day, from its agenda. */
export function dayLoad(items: AgendaItem[]): DayLoad {
  let lectureMin = 0;
  const sessions: DayLoad["sessions"] = [];
  for (const it of items) {
    if (it.kind === "lecture") lectureMin += Math.max(0, it.end - it.start);
    // Dated one-off events (an exam, a deadline) are appointments, not study time.
    if (it.kind === "task" && !isAppointment(it.task)) sessions.push({ key: it.key, code: it.task.courseCode, min: Math.max(0, it.task.durationMinutes || 0), done: it.done });
  }
  const studyMin = sessions.reduce((n, s) => n + s.min, 0);
  const doneMin = sessions.filter((s) => s.done).reduce((n, s) => n + s.min, 0);
  return { lectureMin, sessions, studyMin, doneMin };
}

/** The agenda and the load of each day of the week. */
export function weekPlan(days: Date[], input: AgendaInput): { items: AgendaItem[]; load: DayLoad }[] {
  return days.map((d) => {
    const items = buildAgenda(d, input);
    return { items, load: dayLoad(items) };
  });
}

export interface CourseShare {
  code: string;
  name: string;
  sessions: number;
  plannedMin: number;
  doneMin: number;
}

/**
 * Weekly study time per course: every current course (even with no
 * session, so a forgotten course shows up), then courses that only appear
 * in the plan. Dated one-off events are left out — they are appointments,
 * not study time.
 */
export function courseShares(
  courses: { code: string; name: string }[],
  tasks: PlanTask[],
  completed: string[],
  /** Reviews before exams this week, already worked out. */
  reviews: { code: string; name: string; minutes: number; done: boolean }[] = [],
): CourseShare[] {
  const done = new Set(completed);
  const week = weekOf(new Date());
  const moved = movedKeys(tasks);
  const rows = new Map<string, CourseShare>();
  for (const c of courses) {
    if (!c.code || rows.has(c.code)) continue;
    rows.set(c.code, { code: c.code, name: c.name || c.code, sessions: 0, plannedMin: 0, doneMin: 0 });
  }
  for (const t of tasks) {
    // appointments are not study; a moved session counts once, in the week it stands in
    if (isDatedEvent(t) ? isAppointment(t) || weekOf(parseDay(t.targetDate!)) !== week : moved.has(doneKey(t, week))) continue;
    const code = (t.courseCode || "").trim() || "—";
    const row = rows.get(code) ?? { code, name: t.courseName || code, sessions: 0, plannedMin: 0, doneMin: 0 };
    const min = Math.max(0, t.durationMinutes || 0);
    row.sessions += 1;
    row.plannedMin += min;
    if (isTaskDone(done, t, week)) row.doneMin += min;
    rows.set(code, row);
  }
  for (const r of reviews) {
    const row = [...rows.values()].find((x) => courseKey(x.code) === courseKey(r.code)) ?? { code: r.code || r.name, name: r.name, sessions: 0, plannedMin: 0, doneMin: 0 };
    row.sessions += 1;
    row.plannedMin += r.minutes;
    if (r.done) row.doneMin += r.minutes;
    rows.set(row.code, row);
  }
  return [...rows.values()].sort((a, b) => b.plannedMin - a.plannedMin);
}

/** Something with an hour, in the strip: minutes after midnight. */
export interface Block {
  key: string;
  kind: "lecture" | "study" | "exam" | "date";
  start: number;
  end: number;
  done: boolean;
}

/** A day's blocks. What has no hour yet is not drawn at one. */
export function blocksOf(items: AgendaItem[]): Block[] {
  return items.flatMap((it, i): Block[] => {
    if (it.kind === "prayer" || (it.kind === "task" && it.open)) return [];
    const kind = it.kind !== "task" ? it.kind : isAppointment(it.task) ? "date" : "study";
    return [{ key: `${kind}${it.start}-${i}`, kind, start: it.start, end: Math.max(it.end, it.start + 15), done: it.kind === "task" && it.done }];
  });
}

/** Minutes of study a day still has to find an hour for: the strip cannot draw them. */
export const unplacedOf = (items: AgendaItem[]): number => items.reduce((n, it) => n + (it.kind === "task" && it.open && !it.done ? it.task.durationMinutes : 0), 0);

/** The hours the strip shows: a school day, wider when the week has something outside it. Whole even hours. */
export function hoursShown(days: Block[][]): { from: number; to: number; lines: number[] } {
  const all = days.flat();
  const from = Math.floor(Math.min(8 * 60, ...all.map((b) => b.start)) / 120) * 120;
  const to = Math.ceil(Math.max(18 * 60, ...all.map((b) => b.end)) / 120) * 120;
  const step = to - from > 12 * 60 ? 240 : 120;
  const lines: number[] = [];
  for (let m = Math.ceil(from / step) * step; m <= to; m += step) lines.push(m);
  return { from, to, lines };
}
