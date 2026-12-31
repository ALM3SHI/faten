/**
 * What the agent's tools returned, as things to use under its answer
 * (components/chat/result-card.tsx): what it did, with a way back; a week it
 * proposes; or the facts it read. The server's own results are read, never the
 * answer's words, so a card cannot say what did not happen. They are kept with
 * the conversation, so an old chat shows them too.
 */
import type { AbsenceLevel } from "@/lib/attendance";
import { normalizeExam, type Exam } from "@/lib/exams";
import { isDatedEvent, type PlanTask, type StudyPlan } from "@/store/planStore";

export interface DayLecture {
  course: string;
  start: string;
  end: string;
  room: string | null;
  building: string | null;
  prayer: string | null;
}
export interface AbsenceRow {
  code: string;
  name: string;
  remaining: number;
  unexcused: number;
  allowed: number;
  level: AbsenceLevel;
}

export type ResultCard =
  | { kind: "absence"; code: string; id: string; date: string; excused: boolean; already: boolean; row: AbsenceRow }
  | { kind: "exam"; exam: Exam; warning: string | null; already: boolean }
  | { kind: "session"; did: "added" | "moved" | "done"; task: PlanTask; before: PlanTask | null }
  | { kind: "goal"; target: number; before: number }
  | { kind: "week"; plan: StudyPlan; replaces: number }
  | { kind: "day"; date: string; weekday: string; lectures: DayLecture[] }
  | { kind: "left"; rows: AbsenceRow[] }
  | { kind: "exams"; exams: Exam[]; warning: string | null };

export type ToolLog = { tool?: string; args?: Record<string, unknown>; result?: unknown }[] | undefined;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function rowOf(r: Raw): AbsenceRow | null {
  const name = str(r.name) || str(r.code);
  if (!name || typeof r.remaining_unexcused !== "number") return null;
  return { code: str(r.code), name, remaining: r.remaining_unexcused, unexcused: num(r.unexcused), allowed: num(r.max_unexcused), level: (str(r.level) || "safe") as AbsenceLevel };
}

function taskOf(v: unknown): PlanTask | null {
  const t = obj(v);
  if (!str(t.title) || !str(t.suggestedDay)) return null;
  return { ...(t as unknown as PlanTask), courseCode: str(t.courseCode), suggestedTime: str(t.suggestedTime), durationMinutes: num(t.durationMinutes) };
}

const LEVELS: AbsenceLevel[] = ["deprived", "danger", "warning", "safe"];

const READERS: Record<string, (r: Raw) => ResultCard | null> = {
  record_absence(r) {
    const rec = obj(r.recorded);
    const row = rowOf({ code: rec.code, name: rec.course, ...obj(r.status) });
    if (!row || !str(rec.id) || !str(rec.date)) return null;
    return { kind: "absence", code: row.code, id: str(rec.id), date: str(rec.date), excused: rec.excused === true, already: r.already === true, row };
  },
  add_upcoming_exam(r) {
    const e = obj(r.exam);
    const exam = str(e.id) ? normalizeExam(str(e.id), e) : null;
    return exam && { kind: "exam", exam, warning: str(r.warning).replace(/^تنبيه:\s*/, "") || null, already: r.already === true };
  },
  modify_study_session(r) {
    const task = taskOf(r.modified_task);
    return task && { kind: "session", did: "moved", task, before: taskOf(r.before) };
  },
  complete_task(r) {
    const task = taskOf(r.task);
    return task && { kind: "session", did: "done", task, before: null };
  },
  emit_client_action(r) {
    const did = obj(r.did);
    const task = taskOf(did.task);
    if (task) return { kind: "session", did: "added", task, before: null };
    return typeof did.target === "number" && typeof did.before === "number" && did.before !== did.target ? { kind: "goal", target: did.target, before: did.before } : null;
  },
  create_study_plan(r) {
    const plan = obj(r.plan);
    const tasks = list(plan.tasks).map(taskOf).filter((t): t is PlanTask => t !== null && t.suggestedTime !== "" && !isDatedEvent(t));
    if (r.proposed !== true || !tasks.length) return null;
    return { kind: "week", plan: { overview: str(plan.overview), tasks, dailySummary: (Array.isArray(plan.dailySummary) ? plan.dailySummary : []) as StudyPlan["dailySummary"] }, replaces: num(r.replaces) };
  },
  get_day_schedule(r) {
    const lectures = list(r.lectures)
      .map((l) => ({
        course: str(l.course) || str(l.code),
        start: str(l.start),
        end: str(l.end),
        room: str(l.room) || str(l.location).split(" / ").at(-1) || null,
        building: str(l.location).includes(" / ") ? str(l.location).split(" / ")[0] : null,
        prayer: (Array.isArray(l.prayer_during) ? l.prayer_during.map(String).join("، ") : "") || null,
      }))
      .filter((l) => l.course && l.start);
    return lectures.length && str(r.date) ? { kind: "day", date: str(r.date), weekday: str(r.weekday), lectures } : null;
  },
  get_attendance_status(r) {
    // the closest to the limit first; a course never missed says nothing
    const rows = list(r.courses).map(rowOf).filter((x): x is AbsenceRow => x !== null);
    const near = rows.filter((x) => rows.length === 1 || x.unexcused > 0 || x.level !== "safe").sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.remaining - b.remaining);
    return near.length ? { kind: "left", rows: near.slice(0, 3) } : null;
  },
  get_upcoming_exams(r) {
    const exams = list(r.exams).map((e) => (str(e.id) ? normalizeExam(str(e.id), e) : null)).filter((e): e is Exam => e !== null);
    const clash = list(r.conflicts).find((c) => c.kind === "overlap");
    const names = clash && Array.isArray(clash.subjects) ? clash.subjects.map(String) : [];
    return exams.length ? { kind: "exams", exams: exams.slice(0, 3), warning: names.length === 2 ? `${names[0]} و${names[1]} في نفس الوقت.` : null } : null;
  },
};
/** The semester tool's old name now proposes a week too. */
READERS.generate_semester_master_plan = READERS.create_study_plan;

const DOES = new Set<ResultCard["kind"]>(["absence", "exam", "session", "goal", "week"]);
const FACTS_SHOWN = 2;

/**
 * The cards of one answer. When it did something, that is what matters, and
 * what it read on the way stays in the line above; otherwise the facts, the
 * last read first: that is what the answer rests on.
 */
export function cardsOf(actions: ToolLog): ResultCard[] {
  const all: ResultCard[] = [];
  for (const a of Array.isArray(actions) ? actions : []) {
    const r = obj(a?.result);
    if (r.success !== true) continue;
    const card = READERS[a.tool ?? ""]?.(r);
    if (!card) continue;
    // asked for again in the same answer: the newer one counts
    const same = all.findIndex((c) => c.kind === card.kind && (!DOES.has(card.kind) || card.kind === "week" || card.kind === "goal"));
    if (same >= 0) all.splice(same, 1);
    all.push(card);
  }
  const did = all.filter((c) => DOES.has(c.kind));
  return did.length ? did : all.reverse().slice(0, FACTS_SHOWN);
}

/** The pages a card already leads to: no second button for them. */
export const CARD_PATHS: Record<ResultCard["kind"], string[]> = {
  absence: ["/attendance"],
  left: ["/attendance"],
  exam: ["/exams"],
  exams: ["/exams"],
  week: ["/plan", "/time"],
  session: ["/plan", "/time"],
  day: ["/schedule"],
  goal: [],
};
