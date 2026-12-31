/**
 * The free time in a day: what is left between lectures, sessions with an hour
 * and exams, with time kept for each prayer. «اليوم» says it in words, and the
 * study still to do is put into it.
 */

import { buildAgenda, type AgendaInput, type AgendaItem } from "@/lib/agenda";
import { dayKey, parseDay } from "@/lib/day";
import { prayerSpans } from "@/lib/prayer-times";
import type { Due } from "@/lib/due";

/** Study is not put outside these hours. */
export const DAY_START = 7 * 60;
export const DAY_END = 23 * 60 + 30;
/** On a day still to come: nobody plans a session for dawn. */
const PLAN_FROM = 9 * 60;
/** Less than this between two things is a walk between rooms, not free time. */
export const MIN_GAP = 30;

export type Span = [start: number, end: number];

export interface Gap {
  start: number;
  end: number;
  /** Prayers inside it, by name. */
  prayers: string[];
  /** Its stretches with no prayer in them: where a session can go. */
  stretches: Span[];
  /** What ends it; null after the last thing of the day. */
  next: AgendaItem | null;
}

/** What takes its own hour: a done session gives its time back. */
const holds = (it: AgendaItem) => it.kind !== "prayer" && !(it.kind === "task" && (it.open || it.done));

/** The free time of a day from `from` on. The last gap runs to the end of the day. */
export function gapsIn(items: AgendaItem[], date: Date, from = DAY_START, held: Span[] = []): Gap[] {
  const busy = [
    ...items.filter(holds).map((it) => ({ start: it.start, end: it.end, it: it as AgendaItem | null })),
    ...held.map(([start, end]) => ({ start, end, it: null })),
  ].sort((a, b) => a.start - b.start);
  const prayers = prayerSpans(date);
  const out: Gap[] = [];
  const add = (start: number, end: number, next: AgendaItem | null) => {
    if (end - start < MIN_GAP) return;
    const inside = prayers.filter((p) => p.start < end && p.end > start);
    const stretches: Span[] = [];
    let at = start;
    for (const p of inside) {
      if (p.start - at >= MIN_GAP) stretches.push([at, p.start]);
      at = Math.max(at, p.end);
    }
    if (end - at >= MIN_GAP) stretches.push([at, end]);
    if (stretches.length) out.push({ start, end, prayers: inside.filter((p) => p.start >= start).map((p) => p.name), stretches, next });
  };
  let at = from;
  for (const b of busy) {
    if (b.start > at) add(at, b.start, b.it);
    at = Math.max(at, b.end);
  }
  add(at, DAY_END, null);
  return out;
}

const quarter = (m: number) => Math.ceil(m / 15) * 15;

/** When a session this long can start in a gap (on the quarter, no prayer inside it); null when it does not fit. */
export function fitsAt(gap: Gap, minutes: number): number | null {
  for (const [start, end] of gap.stretches) {
    const t = quarter(start);
    if (t + minutes <= end) return t;
  }
  return null;
}

export interface Place {
  date: Date;
  start: number;
}

interface Search {
  now: Date;
  input: AgendaInput;
  restDay?: number;
  /** Time already promised to others, by day. */
  taken?: Map<string, Span[]>;
}

/** The days a session can stand on: a review keeps its own day, a weekly session has the rest of its week. */
function daysFor(due: Due, { now, restDay }: Search): Date[] {
  if (due.task.review) return [parseDay(due.date)];
  return Array.from({ length: 7 - now.getDay() }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)).filter((d) => d.getDay() !== restDay);
}

/** Every free time for a session, in order, an hour apart inside one stretch. */
function* timesFor(due: Due, s: Search): Generator<Place> {
  const today = dayKey(s.now);
  for (const date of daysFor(due, s)) {
    const key = dayKey(date);
    const from = key === today ? Math.max(DAY_START, s.now.getHours() * 60 + s.now.getMinutes()) : PLAN_FROM;
    // its own hour is not in its own way
    const items = buildAgenda(date, { ...s.input, prayers: undefined }).filter((it) => !(it.kind === "task" && it.key === due.key));
    for (const gap of gapsIn(items, date, from, s.taken?.get(key))) {
      for (const [start, end] of gap.stretches) for (let t = quarter(start); t + due.minutes <= end; t += 60) yield { date, start: t };
    }
  }
}

/** Up to `n` other times for a session: one from each day first, then more of the same days. */
export function laterTimes(due: Due, now: Date, input: AgendaInput, restDay?: number, n = 3, /** Its hour today: put off means after it. */ after = -1): Place[] {
  const all = [...timesFor(due, { now, input, restDay })].filter((p) => dayKey(p.date) !== due.date || p.start > after);
  const spread: Place[] = [];
  // two from the first day, so «later today» is a choice, then the days after it
  for (const p of all) {
    const same = spread.filter((x) => dayKey(x.date) === dayKey(p.date));
    if (same.length < (due.task.review ? n : spread.length === same.length ? 2 : 1) && same.every((x) => p.start - x.start >= 90)) spread.push(p);
    if (spread.length === n) break;
  }
  for (const p of all) if (spread.length < n && !spread.some((x) => x.start === p.start && dayKey(x.date) === dayKey(p.date))) spread.push(p);
  return spread.sort((a, b) => a.date.getTime() - b.date.getTime() || a.start - b.start);
}

/** More catching up than this in one day is a plan nobody keeps. */
const A_DAY = 2;

/** A place this week for each missed session, one never on top of another; null when none is left. */
export function placesFor(missed: Due[], now: Date, input: AgendaInput, restDay?: number): (Place | null)[] {
  const taken = new Map<string, Span[]>();
  return missed.map((due) => {
    let place: Place | null = null;
    for (const p of timesFor(due, { now, input, restDay, taken })) {
      place ??= p;
      // the first free time, unless that day already has its share and another day has room
      if ((taken.get(dayKey(p.date))?.length ?? 0) < A_DAY) {
        place = p;
        break;
      }
    }
    if (place) {
      const key = dayKey(place.date);
      taken.set(key, [...(taken.get(key) ?? []), [place.start, place.start + due.minutes]]);
    }
    return place;
  });
}
