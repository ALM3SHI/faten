/**
 * What is due and was missed, and lengths said in words. Apart from lib/gaps.ts
 * because pages that only need these need not load the prayer times.
 */
import { buildAgenda, isAppointment, type AgendaInput, type AgendaItem } from "@/lib/agenda";
import { dayKey } from "@/lib/day";
import type { PlanTask } from "@/store/planStore";

/** A session still to do. */
export interface Due {
  task: PlanTask;
  key: string;
  minutes: number;
  /** The day it belongs to. */
  date: string;
  /** Its hour, if that has passed without it. */
  was: number | null;
}

type TaskItem = Extract<AgendaItem, { kind: "task" }>;
export const asDue = (it: TaskItem, date: string, passed = false): Due => ({ task: it.task, key: it.key, minutes: it.task.durationMinutes, date, was: passed ? it.start : null });

/** Sessions of this week whose hour passed without them, today's first, then the latest. */
export function missedSessions(now: Date, input: AgendaInput): Due[] {
  const minute = now.getHours() * 60 + now.getMinutes();
  const out: Due[] = [];
  for (let back = 0; back <= now.getDay(); back++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    for (const it of buildAgenda(date, { ...input, prayers: undefined })) {
      if (it.kind !== "task" || it.done || it.open || isAppointment(it.task)) continue;
      if (back > 0 || Math.max(it.end, it.start + 1) <= minute) out.push(asDue(it, dayKey(date), true));
    }
  }
  return out;
}

/** Reviews of a day that have no hour yet. */
export function openSessions(items: AgendaItem[], date: string): Due[] {
  return items.flatMap((it) => (it.kind === "task" && it.open && !it.done ? [asDue(it, date)] : []));
}

/** 40 → «40 دقيقة»، 90 → «ساعة ونص»، 260 → «4 ساعات و20 دقيقة». */
export function lengthInWords(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const minutes = m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m >= 3 && m <= 10 ? `${m} دقايق` : `${m} دقيقة`;
  if (h === 0) return m === 0 ? "أقل من دقيقة" : minutes;
  const hours = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  if (m === 0) return hours;
  return `${hours} و${m === 30 ? "نص" : m === 15 ? "ربع" : minutes}`;
}
