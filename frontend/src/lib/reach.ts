/**
 * Where a student stands on the way to the degree, and what is still open.
 *
 * Two different things, and the page shows them as two: the hours passed only
 * ever grow (the road), the GPA is an average and can fall (the line above it).
 *
 * Which hours a GPA is an average over: every graded attempt since joining,
 * failed and repeated ones too. That is the regulation's own definition
 * («المعدل التراكمي»: كل المقررات التي درسها منذ التحاقه بالجامعة) and what the
 * advisor does (backend/services/advisor/profile.py). Its one exception, a
 * course repeated after all plan hours are done, comes graded «NP» on the
 * record and so is already out.
 */
import { gradePoints } from "@/lib/grade-scale";
import { maxAchievableGpa, requiredToGraduate } from "@/lib/graduation";
import { isPassed } from "@/lib/record-status";
import { extractYearKey } from "@/lib/transcript-utils";

export interface ReachCourse {
  code: string;
  creditHours: number;
  grade?: string | null;
  gradePoints?: number | null;
  semester?: string | null;
}

export interface Standing {
  /** The GPA as the student knows it, 0 before the first graded course. */
  gpa: number;
  /** Hours it is an average over, and their points. */
  graded: number;
  points: number;
  /** Hours passed: how far along the road. */
  done: number;
  plan: number | null;
  /** Plan hours not passed yet. */
  left: number | null;
  /** Hours registered this term. */
  term: number;
}

export interface TermPoint {
  semester: string;
  label: string;
  /** The term's own GPA. */
  gpa: number;
  /** The GPA after it, and what the term did to it. */
  cumulative: number;
  change: number | null;
  hours: number;
  /** Hours passed by its end. */
  done: number;
}

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const pointsOf = (c: ReachCourse) => c.gradePoints ?? gradePoints(c.grade);

/** The graded attempts, each once: a row read twice from the file is not two attempts. */
export function gradedAttempts<C extends ReachCourse>(courses: readonly C[]): C[] {
  const seen = new Set<string>();
  return courses.filter((c) => {
    if (pointsOf(c) === null || !(c.creditHours > 0)) return false;
    const key = `${c.code}|${c.semester ?? ""}|${c.grade ?? ""}`;
    if (c.code && seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Hours of the courses passed, a repeated one once. */
export function passedHours(courses: readonly ReachCourse[]): number {
  const by = new Map<string, number>();
  for (const [i, c] of courses.entries()) if (isPassed(c.grade)) by.set(c.code || `#${i}`, c.creditHours || 0);
  return sum([...by.values()]);
}

export function standingOf({
  gpa,
  courses,
  earnedHours,
  planHours,
  termHours,
}: {
  gpa: number | null | undefined;
  courses: readonly ReachCourse[];
  /** «Passed Hrs» as the record states them; counted from the courses when it does not. */
  earnedHours: number | null | undefined;
  planHours: number | null;
  termHours: number;
}): Standing {
  const rows = gradedAttempts(courses);
  const done = Math.max(0, earnedHours ?? passedHours(courses));
  let graded = sum(rows.map((c) => c.creditHours));
  const exact = sum(rows.map((c) => pointsOf(c)! * c.creditHours));
  const computed = graded > 0 ? exact / graded : 0;
  const shown = gpa && gpa > 0 ? gpa : Math.round(computed * 100) / 100;
  // a GPA typed by hand, with no courses behind it: the hours passed are the best we know
  if (!graded && shown > 0) graded = done;
  // the courses carry more digits than the GPA; use them while they tell the same number,
  // or a grade under the GPA on the page could seem to lift it
  const points = rows.length && Math.abs(computed - shown) <= 0.00501 ? exact : shown * graded;
  return { gpa: shown, graded, points, done, plan: planHours, left: planHours === null ? null : Math.max(0, planHours - done), term: Math.max(0, termHours) };
}

const season = (s: string) => (/صيف|ثالث|summer|third/i.test(s) ? 3 : /ثاني|second/i.test(s) ? 2 : 1);

export function shortTermLabel(semester: string): string {
  const year = semester.match(/\d{4}/)?.[0] ?? "";
  if (/الأول/.test(semester)) return `الفصل الأول ${year}`.trim();
  if (/الثاني/.test(semester)) return `الفصل الثاني ${year}`.trim();
  if (/الثالث|الصيف/.test(semester)) return `الفصل الصيفي ${year}`.trim();
  return semester;
}

/** The finished terms, oldest first. */
export function termsOf(courses: readonly ReachCourse[], standing: Standing): TermPoint[] {
  const by = new Map<string, ReachCourse[]>();
  for (const c of gradedAttempts(courses)) if (c.semester) by.set(c.semester, [...(by.get(c.semester) ?? []), c]);
  const ordered = [...by.entries()].sort(([a], [b]) => {
    const [ya, yb] = [extractYearKey(a), extractYearKey(b)];
    return ya === yb ? season(a) - season(b) || a.localeCompare(b) : ya - yb;
  });
  const passed = new Map<string, number>();
  let hours = 0;
  let points = 0;
  const terms = ordered.map(([semester, rows]) => {
    const h = sum(rows.map((c) => c.creditHours));
    const p = sum(rows.map((c) => pointsOf(c)! * c.creditHours));
    const before = hours ? points / hours : null;
    hours += h;
    points += p;
    for (const c of rows) if (isPassed(c.grade)) passed.set(c.code, c.creditHours);
    const cumulative = points / hours;
    return { semester, label: shortTermLabel(semester), gpa: p / h, cumulative, change: before === null ? null : cumulative - before, hours: h, done: sum([...passed.values()]) };
  });
  // hours passed outside any term we know (credited from another university) came first
  const before = standing.done - (terms.at(-1)?.done ?? 0);
  return terms.map((t) => ({ ...t, done: Math.min(standing.done, Math.max(0, t.done + before)) }));
}

/** The GPA after `hours` more, at an average of `average`. */
export const gpaAfter = (s: Standing, hours: number, average: number) => (s.graded + hours > 0 ? (s.points + average * hours) / (s.graded + hours) : average);

export interface Expected {
  code: string;
  credits: number;
  /** Points of the grade picked, or null: counted at the GPA of today, so it changes nothing. */
  points: number | null;
}

/** The standing once this term's courses end with these grades. */
export function afterTerm(s: Standing, rows: readonly Expected[], alreadyPassed: ReadonlySet<string> = new Set()): Standing {
  const hours = sum(rows.map((r) => r.credits));
  const points = s.points + sum(rows.map((r) => (r.points ?? (s.graded ? s.points / s.graded : 0)) * r.credits));
  const graded = s.graded + hours;
  const done = s.done + sum(rows.filter((r) => r.points !== 0 && !alreadyPassed.has(r.code)).map((r) => r.credits));
  const untouched = rows.every((r) => r.points === null);
  return { gpa: untouched ? s.gpa : graded ? points / graded : 0, graded, points, done, plan: s.plan, left: s.plan === null ? null : Math.max(0, s.plan - done), term: 0 };
}

const two = (n: number) => Math.round(n * 100) / 100;
/** The difference between two GPAs as they are written, so what is said is what is seen. */
export const seenChange = (from: number, to: number) => two(two(to) - two(from));

export type Verdict =
  /** No grade yet. */
  | { kind: "fresh" }
  | { kind: "noTarget"; best: number }
  | { kind: "noPlan" }
  /** `alone`: the average that gets there in this one term, when one term can. */
  | { kind: "reach"; need: number; hard: boolean; best: number; alone: number | null; termBest: number | null }
  | { kind: "far"; best: number; goals: Goal[] }
  /** `keep`: the average that keeps it; null when the plan is unknown or any pass does. */
  | { kind: "there"; keep: number | null; safe: boolean; best: number }
  | { kind: "done"; short: number };

export interface Goal {
  target: number;
  need: number;
}

export function verdictOn(s: Standing, target: number): Verdict {
  if (!(s.graded > 0) || !(s.gpa > 0)) return { kind: "fresh" };
  const best = bestOf(s);
  if (s.left === 0) return { kind: "done", short: target > 0 ? Math.max(0, target - s.gpa) : 0 };
  if (!(target > 0)) return { kind: "noTarget", best };
  const there = Math.round(s.gpa * 100) >= Math.round(target * 100);
  if (s.left === null) return there ? { kind: "there", keep: Math.min(4, target), safe: false, best } : { kind: "noPlan" };
  const r = requiredToGraduate({ targetGpa: target, gradedHours: s.graded, points: s.points, remainingHours: s.left });
  if (there) return { kind: "there", keep: r.raw > 1 ? Math.min(target, r.value) : null, safe: r.raw <= 1, best };
  if (r.status === "impossible") return { kind: "far", best, goals: nearerGoals(s) };
  const term = Math.min(s.term, s.left);
  const one = term > 0 && term < s.left ? requiredToGraduate({ targetGpa: target, gradedHours: s.graded, points: s.points, remainingHours: term }) : null;
  return {
    kind: "reach",
    need: r.value,
    hard: r.status === "stretch",
    best,
    alone: one && one.status !== "impossible" ? one.value : null,
    termBest: one ? floorTo(gpaAfter(s, term, 4), 0.01) : null,
  };
}

export const bestOf = (s: Standing) => maxAchievableGpa({ currentGpa: s.graded ? s.points / s.graded : 0, gradedHours: s.graded, remainingHours: s.left });

const floorTo = (n: number, step: number) => Math.round(Math.floor(n / step + 1e-6) * step * 100) / 100;

/** One or two targets the rest of the plan can still reach, as round as they can be: a brave one first. */
export function nearerGoals(s: Standing): Goal[] {
  if (!s.left) return [];
  const goal = (target: number): Goal => ({ target, need: requiredToGraduate({ targetGpa: target, gradedHours: s.graded, points: s.points, remainingHours: s.left }).value });
  // mostly A where that lifts the GPA, else the ceiling itself
  const brave = gpaAfter(s, s.left, 3.75);
  const top = brave > s.gpa + 0.02 ? brave : bestOf(s);
  let one: Goal[] = [];
  for (const step of [0.25, 0.1, 0.05, 0.01]) {
    const first = floorTo(top, step);
    if (first <= s.gpa + 0.004) continue;
    const second = floorTo((s.gpa + first) / 2, step);
    if (second > s.gpa + 0.004 && second < first) return [goal(first), goal(second)];
    if (!one.length) one = [goal(first)];
  }
  return one;
}

/* ── The picture ─────────────────────────────────────────────────────── */

/** Room around the plot: the target's pill on the left, the scale on the right, the road under it. The pill has its own column, so nothing in the plot can sit on it. */
export const FRAME = { left: 66, right: 38, top: 30, road: 76, ground: 14 };

export interface ReachDrawing {
  x: (hours: number) => number;
  y: (gpa: number) => number;
  ticks: { value: number; y: number }[];
  /** The GPA through the finished terms. */
  past: string;
  dots: { x: number; y: number; line: number }[];
  now: { x: number; y: number } | null;
  /** This term as it is being tried out. */
  tried: { x: number; y: number; path: string } | null;
  area: string;
  ceiling: string;
  /** The way to the target, or the way it is kept. */
  way: string;
  pill: { y: number } | null;
  best: { y: number; value: number } | null;
  road: { y: number; from: number; to: number; done: number; term: number; end: number };
  /** Hours at the left end. */
  span: number;
}

const path = (ps: [number, number][]) => ps.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** Everything the picture draws, worked out in its own pixels. Hours run from the right, the way the page reads. */
export function drawReach({ standing: s, terms, target, tried, width, height }: { standing: Standing; terms: readonly TermPoint[]; target: number; tried?: Standing; width: number; height: number }): ReachDrawing {
  const verdict = verdictOn(tried ?? s, target);
  const start = tried ?? s;
  const has = s.graded > 0 && s.gpa > 0;
  // without a plan the road goes on: one term ahead is all that can be said
  const ahead = start.left ?? (tried ? 0 : s.term || 15);
  const span = Math.max(1, s.plan ?? (start.done + ahead) * 1.12, start.done);
  const right = width - FRAME.right;
  const x = (h: number) => right - (Math.min(h, span) / span) * (right - FRAME.left);

  const onWay = target > 0 && start.left !== null && start.left > 0 && (verdict.kind === "reach" || (verdict.kind === "there" && !verdict.safe));
  const lows = [...(has ? [s.gpa] : [3]), ...terms.map((t) => t.gpa), ...(target > 0 ? [target] : []), ...(tried?.gpa ? [tried.gpa] : [])];
  const lowest = Math.max(0, Math.min(3.25, Math.floor((Math.min(...lows) - 0.08) * 4) / 4));
  const bottom = height - FRAME.road;
  const y = (g: number) => FRAME.top + ((4 - Math.max(lowest, Math.min(4, g))) / (4 - lowest)) * (bottom - FRAME.top);
  const step = 4 - lowest > 2.5 ? 1 : 4 - lowest > 1 ? 0.5 : 0.25;
  const ticks = Array.from({ length: Math.floor((4 - lowest) / step + 1e-6) + 1 }, (_, i) => ({ value: 4 - i * step, y: y(4 - i * step) }));

  const finished = terms.map((t): [number, number] => [x(t.done), y(t.cumulative)]);
  const now: [number, number] | null = has ? [x(s.done), y(s.gpa)] : null;
  if (now && finished.length) finished[finished.length - 1] = now;
  const from: [number, number] | null = tried?.gpa ? [x(tried.done), y(tried.gpa)] : now;

  const N = 40;
  const along = (average: number) =>
    Array.from({ length: N + 1 }, (_, i): [number, number] => {
      const h = (ahead * i) / N;
      // the first point is the GPA as shown, not its last digits
      return [x(start.done + h), i ? y(gpaAfter(start, h, average)) : from ? from[1] : y(average)];
    });
  const top = ahead > 0 ? along(4) : [];
  const required = onWay ? requiredToGraduate({ targetGpa: target, gradedHours: start.graded, points: start.points, remainingHours: start.left }).raw : 0;
  const wanted = onWay ? along(required) : !has && target > 0 ? along(target) : [];
  // the area is what a student can still gain, and below the line only what keeps the target
  const floor = top.map(([px], i): [number, number] => [px, Math.max(from ? from[1] : y(target > 0 ? target : lowest), wanted.length && has ? wanted[i][1] : 0)]);

  const best = top.length && has && start.left ? bestOf(start) : null;
  const end = top.at(-1);
  const pill = target > 0 ? { y: y(target) } : null;

  return {
    x, y, ticks, span,
    past: finished.length > 1 ? path(finished) : "",
    dots: terms.map((t, i) => ({ x: finished[i][0], y: y(t.gpa), line: finished[i][1] })),
    now: now && { x: now[0], y: now[1] },
    tried: tried?.gpa && now && from ? { x: from[0], y: from[1], path: path([now, from]) } : null,
    area: top.length ? `${path(top)}${path([...floor].reverse()).replace("M", "L")}Z` : "",
    ceiling: top.length ? path(top) : "",
    way: wanted.length ? path(wanted) : "",
    pill,
    best: best !== null && end ? { y: end[1] - 9, value: best } : null,
    road: { y: height - FRAME.ground, from: right, to: FRAME.left, done: x(s.done), term: x(tried ? tried.done : s.done + s.term), end: x(span) },
  };
}
