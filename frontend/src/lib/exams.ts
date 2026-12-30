/**
 * The student's exam timetable — countdowns, clashes and a study plan that
 * spreads review time over the days before each exam.
 *
 * Exams are stored one per document at users/{uid}/exams/{id}, in the same
 * shape the agent's add_upcoming_exam tool writes (backend/services/exams.py
 * is the Python twin of the helpers here).
 */

export type ExamType = "final" | "midterm" | "quiz" | "exam" | "assignment";

export interface Exam {
  id: string;
  subject: string;
  course_code: string | null;
  /** YYYY-MM-DD (Makkah calendar day). */
  date: string;
  /** HH:MM, 24h. */
  time: string | null;
  duration_minutes: number;
  location: string | null;
  exam_type: ExamType;
  notes: string;
  done: boolean;
  createdAt?: string;
  updatedAt?: string;
  source?: "app" | "agent";
  /** Review done for it: minutes per day ("2026-12-30": 60). Saved with the exam, so it follows the student. */
  studied?: Record<string, number>;
}

export const DEFAULT_EXAM_MINUTES = 120;
export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  final: "نهائي",
  midterm: "فصلي",
  quiz: "كويز",
  exam: "اختبار",
  assignment: "تسليم",
};
const EXAM_TYPES = Object.keys(EXAM_TYPE_LABELS) as ExamType[];
const AR_WEEKDAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const AR_DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => AR_DIGITS[d]);

/** "2026-12-27" → local Date at midnight (no UTC shift). */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Local Date → "YYYY-MM-DD". */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

export function weekdayAr(day: string): string {
  return AR_WEEKDAYS[parseDay(day).getDay()];
}

/** "10:00 AM" / "2 م" / "٩:٣٠" / "14:30" → "HH:MM"; null when unreadable. */
export function normalizeTime(value: unknown): string | null {
  if (value == null) return null;
  const s = toLatin(String(value)).trim().toLowerCase();
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م|صباحا|صباحاً|مساء|مساءً)?$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  const suffix = m[3] ?? "";
  if ((suffix.startsWith("p") || suffix.startsWith("م")) && hour < 12) hour += 12;
  if ((suffix.startsWith("a") || suffix.startsWith("ص")) && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Clean a Firestore/agent document; null when it has no valid date. */
export function normalizeExam(id: string, raw: Record<string, unknown>): Exam | null {
  const date = toLatin(String(raw.date ?? "")).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parseDay(date).getTime())) return null;
  const duration = Number(raw.duration_minutes ?? DEFAULT_EXAM_MINUTES);
  const type = String(raw.exam_type ?? "exam") as ExamType;
  const code = raw.course_code ? String(raw.course_code).trim().toUpperCase() : "";
  const studied = Object.fromEntries(
    Object.entries((raw.studied ?? {}) as Record<string, unknown>).flatMap(([day, min]) => (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number(min) > 0 ? [[day, Number(min)]] : [])),
  );
  const location = raw.location ? String(raw.location).trim() : "";
  return {
    id,
    subject: String(raw.subject ?? (code || "اختبار")).trim() || "اختبار",
    course_code: code || null,
    date,
    time: normalizeTime(raw.time),
    duration_minutes: Number.isFinite(duration) ? Math.max(15, Math.min(600, Math.round(duration))) : DEFAULT_EXAM_MINUTES,
    location: location || null,
    exam_type: EXAM_TYPES.includes(type) ? type : "exam",
    notes: String(raw.notes ?? ""),
    done: Boolean(raw.done),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    source: raw.source === "agent" ? "agent" : "app",
    ...(Object.keys(studied).length ? { studied } : {}),
  };
}

function sortKey(e: Exam): string {
  return `${e.date} ${e.time ?? "99:99"} ${e.subject}`;
}

export function sortExams(exams: Exam[]): Exam[] {
  return [...exams].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

/** Not done and today or later, soonest first. */
export function upcomingExams(exams: Exam[], today: string): Exam[] {
  return sortExams(exams.filter((e) => !e.done && e.date >= today));
}

/** "اليوم" / "غداً" / "بعد 3 أيام" … */
export function whenLabel(days: number): string {
  if (days <= 0) return "اليوم";
  if (days === 1) return "غداً";
  if (days === 2) return "بعد يومين";
  if (days <= 10) return `بعد ${days} أيام`;
  return `بعد ${days} يوماً`;
}

/** Live countdown to the exam start ("2 يوم 5 ساعة" → structured). */
export function countdown(exam: Exam, now: Date): { days: number; hours: number; minutes: number; started: boolean } {
  const start = parseDay(exam.date);
  const [h, m] = (exam.time ?? "08:00").split(":").map(Number);
  start.setHours(h, m, 0, 0);
  const diff = start.getTime() - now.getTime();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, started: true };
  const totalMinutes = Math.floor(diff / 60_000);
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
    started: false,
  };
}

export interface ExamConflict {
  date: string;
  kind: "overlap" | "same_day";
  exams: [Exam, Exam];
}

const minutesOf = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Same-day pairs; "overlap" when both have times and the slots intersect. */
export function findConflicts(exams: Exam[]): ExamConflict[] {
  const items = sortExams(exams.filter((e) => !e.done));
  const out: ExamConflict[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length && items[j].date === items[i].date; j++) {
      const a = items[i];
      const b = items[j];
      let kind: ExamConflict["kind"] = "same_day";
      if (a.time && b.time) {
        const as = minutesOf(a.time);
        const bs = minutesOf(b.time);
        if (as < bs + b.duration_minutes && bs < as + a.duration_minutes) kind = "overlap";
      }
      out.push({ date: a.date, kind, exams: [a, b] });
    }
  }
  return out;
}

// ──────────────────────────────────────────────────────────────────
// Study plan before the exams
// ──────────────────────────────────────────────────────────────────

export interface StudySession {
  date: string;
  examId: string;
  subject: string;
  minutes: number;
  /** The last study day before this exam. */
  finalReview: boolean;
  done: boolean;
}

export interface ExamStudyPlan {
  days: { date: string; sessions: StudySession[]; examsToday: Exam[] }[];
  /** Planned vs. target minutes per exam. */
  coverage: { examId: string; subject: string; planned: number; target: number }[];
  /** Exams that could not get their target time (too little time left). */
  tight: string[];
}

/** Study already on a day's plan: time taken, and the exam it counts for (null = another course). */
export interface FixedStudy {
  examId: string | null;
  minutes: number;
}

export interface StudyPlanOptions {
  /** Minutes a student can study on a normal day (default 180). */
  dailyMinutes?: number;
  /** Credit hours of an exam's course, to size its target. */
  creditsOf?: (exam: Exam) => number | undefined;
  /** The weekly plan's sessions on a date: reviews fill what they leave. */
  fixedOn?: (date: string) => FixedStudy[];
  /** Day of rest (0 = Sunday): kept free unless an exam is two days away or less. */
  restDay?: number;
}

const BLOCK = 15;
const MIN_SESSION = 30;
/** The day before an exam always has this much review, however full the day is. */
const FINAL_REVIEW = 60;

function targetMinutes(exam: Exam, credits: number | undefined): number {
  const weight = exam.exam_type === "final" ? 1.5 : exam.exam_type === "quiz" ? 0.5 : 1;
  return Math.max(60, Math.round(((credits ?? 3) * 120 * weight) / BLOCK) * BLOCK);
}

const sum = (xs: { minutes: number }[]) => xs.reduce((n, x) => n + x.minutes, 0);

/**
 * Spread review time over the days from `today` up to each exam, around the
 * weekly plan.
 *  • Each exam gets a target (credit hours × 2h; finals ×1.5, quizzes ×0.5),
 *    less what was already studied for it and what the week gives its course.
 *  • What an exam still needs is spread evenly over the days left before it.
 *    When a day has too little time for all of them, it is shared in
 *    proportion to that need — closer exams win. A missed day is spread over
 *    the days left.
 *  • The day before an exam always starts with a final review of it.
 *  • Exam days get half the budget (and nothing for that exam).
 */
export function buildStudyPlan(exams: Exam[], today: string, opts: StudyPlanOptions = {}): ExamStudyPlan {
  const daily = Math.max(MIN_SESSION, opts.dailyMinutes ?? 180);
  const ahead = upcomingExams(exams, today);
  const remaining = new Map<string, number>();
  const target = new Map<string, number>();
  const give = (id: string, minutes: number) => remaining.set(id, Math.max(0, (remaining.get(id) ?? 0) - minutes));
  for (const e of ahead) {
    const t = targetMinutes(e, opts.creditsOf?.(e));
    target.set(e.id, t);
    remaining.set(e.id, t);
    for (const [day, minutes] of Object.entries(e.studied ?? {})) if (day < today) give(e.id, minutes);
    // the week's own sessions for it are known ahead, so reviews only fill the difference
    for (let d = today; d < e.date; d = addDays(d, 1)) for (const f of opts.fixedOn?.(d) ?? []) if (f.examId === e.id) give(e.id, f.minutes);
  }
  const rests = (date: string) => opts.restDay === parseDay(date).getDay();
  /** Days left to study before an exam, days of rest aside. */
  const daysLeft = (from: string, e: Exam) => {
    let n = 0;
    for (let d = from; d < e.date; d = addDays(d, 1)) if (!rests(d) || daysBetween(d, e.date) <= 2) n++;
    return Math.max(1, n);
  };
  const days: ExamStudyPlan["days"] = [];
  const last = ahead.length ? ahead[ahead.length - 1].date : today;

  for (let date = today; date <= last; date = addDays(date, 1)) {
    const examsToday = ahead.filter((e) => e.date === date);
    const fixed = (opts.fixedOn?.(date) ?? []).filter((f) => f.examId === null || ahead.some((e) => e.id === f.examId && e.date > date));
    const allowed = examsToday.length ? Math.floor(daily / 2 / BLOCK) * BLOCK : daily;
    let budget = Math.max(0, Math.floor((allowed - sum(fixed)) / BLOCK) * BLOCK);
    const sessions: StudySession[] = [];
    const add = (e: Exam, minutes: number, finalReview: boolean) => {
      const existing = sessions.find((s) => s.examId === e.id);
      if (existing) existing.minutes += minutes;
      else sessions.push({ date, examId: e.id, subject: e.subject, minutes, finalReview, done: false });
      give(e.id, minutes);
      budget = Math.max(0, budget - minutes);
    };

    // 1. Final review for tomorrow's exams.
    const tomorrow = ahead.filter((e) => e.date === addDays(date, 1));
    for (const e of tomorrow) {
      const share = Math.floor(budget / tomorrow.length / BLOCK) * BLOCK;
      const minutes = Math.min(Math.max(MIN_SESSION, Math.min(share, Math.max(remaining.get(e.id) ?? 0, FINAL_REVIEW))), budget);
      // the week may already hold a session for it that day; only what is missing is forced in
      const own = sum(fixed.filter((f) => f.examId === e.id));
      const least = Math.ceil((Math.min(FINAL_REVIEW / tomorrow.length, allowed) - own) / BLOCK) * BLOCK;
      if (Math.max(minutes, least) >= MIN_SESSION) add(e, Math.max(minutes, least), true);
    }

    // 2. The rest, by need per remaining day.
    const resting = rests(date);
    const open = ahead.filter((e) => e.date > date && (remaining.get(e.id) ?? 0) > 0 && (!resting || daysBetween(date, e.date) <= 2));
    const need = open.map((e) => ({ e, perDay: (remaining.get(e.id) ?? 0) / daysLeft(date, e) }));
    const totalNeed = need.reduce((s, n) => s + n.perDay, 0);
    const pool = budget;
    for (const { e, perDay } of need.sort((a, b) => b.perDay - a.perDay)) {
      if (budget < MIN_SESSION) break;
      const share = Math.floor(((pool * perDay) / totalNeed) / BLOCK) * BLOCK;
      const even = Math.max(MIN_SESSION, Math.ceil(perDay / BLOCK) * BLOCK);
      const minutes = Math.min(share, even, Math.ceil((remaining.get(e.id) ?? 0) / BLOCK) * BLOCK, budget);
      if (minutes < MIN_SESSION) continue;
      add(e, minutes, false);
    }

    // 3. What was already done today stays as it was done.
    if (date === today) {
      for (const e of ahead) {
        const minutes = e.studied?.[today];
        if (!minutes) continue;
        const s = sessions.find((x) => x.examId === e.id);
        if (s) {
          remaining.set(e.id, Math.max(0, (remaining.get(e.id) ?? 0) + s.minutes - minutes));
          Object.assign(s, { minutes, done: true });
        } else {
          sessions.push({ date, examId: e.id, subject: e.subject, minutes, finalReview: false, done: true });
          give(e.id, minutes);
        }
      }
    }

    if (sessions.length || examsToday.length || fixed.some((f) => f.examId)) days.push({ date, sessions, examsToday });
  }

  const coverage = ahead.map((e) => ({
    examId: e.id,
    subject: e.subject,
    target: target.get(e.id) ?? 0,
    planned: (target.get(e.id) ?? 0) - (remaining.get(e.id) ?? 0),
  }));
  return {
    days,
    coverage,
    tight: coverage.filter((c) => c.planned < c.target * 0.6).map((c) => c.examId),
  };
}

/** "ساعتين و30 د" style label for minutes. */
export function minutesLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const hours = h === 0 ? "" : h === 1 ? "ساعة" : h === 2 ? "ساعتين" : `${h} ساعات`;
  if (!hours) return `${m} د`;
  return m ? `${hours} و${m} د` : hours;
}
