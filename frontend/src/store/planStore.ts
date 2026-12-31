/**
 * AI Study Plan Store — persists the Gemini-generated weekly plan.
 *
 * Source of truth for the structured StudyPlan returned by
 * `POST /api/plan/generate-ai`. Consumers:
 *   • /plan page — reads `plan`, dispatches `generatePlan(payload)`,
 *     watches `isGenerating` to drive the loading UI.
 *   • Future Pomodoro session launcher — will reuse `tasks` as the
 *     queue.
 *
 * Persistence: Zustand `persist` middleware → localStorage under
 * `uqu_ai_plan_v1`. The plan + completed-task ids survive reloads
 * without a server round-trip.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api } from "@/lib/api";
import { dayKey, parseDay } from "@/lib/day";

// ── Types (mirror backend/schemas/plan_ai.py) ─────────────────────────

export type PlanPriority = "high" | "medium" | "low";

export type PlanTaskType =
  | "study"
  | "exam"
  | "quiz"
  | "assignment"
  | "project"
  | "other";

export interface PlanTask {
  title: string;
  courseCode: string;
  courseName?: string | null;
  durationMinutes: number;
  suggestedDay: string;     // Arabic day name
  suggestedTime: string;    // HH:MM 24-hour
  priority: PlanPriority;
  reason: string;
  /**
   * Optional calendar date ("YYYY-MM-DD", local) turning this task into a
   * dated "registered event". When unset the task is a normal recurring
   * weekly study session (legacy behavior, AI-generated tasks never set it).
   */
  targetDate?: string;
  /** Optional event category — only meaningful for dated events. */
  taskType?: PlanTaskType;
  /**
   * Set on a review before an exam: worked out from the exam's date
   * (lib/study-plan.ts) and never stored in the plan itself.
   */
  review?: { examId: string; date: string };
}

export interface PlanDailySummary {
  day: string;
  summary: string;
  totalMinutes: number;
}

export interface StudyPlan {
  overview: string;
  tasks: PlanTask[];
  dailySummary: PlanDailySummary[];
}

export interface GeneratePlanPayload {
  courses: {
    code: string;
    name: string;
    creditHours: number;
    difficulty?: "easy" | "medium" | "hard" | null;
  }[];
  schedule: {
    day: string;
    start_time: string;
    end_time: string;
    course_code?: string | null;
    course_name?: string | null;
    type?: string | null;
  }[];
  preferences: {
    learningStyle: string;
    energyPeak: string;
    taskStrategy: string;
    pomodoroFocus: number;
    pomodoroShortBreak: number;
    pomodoroLongBreak: number;
    dayOff: string;
  };
  studentName?: string | null;
  currentGpa?: number | null;
  targetGpa?: number | null;
}

interface GeneratePlanApiResponse {
  plan: StudyPlan;
  model: string;
  generatedAt: string;
}

// Each task's identity for completion tracking. We don't have stable
// ids from the model so we synthesize one from the unique tuple of
// (day, time, courseCode) — the AI is instructed not to schedule the
// same course twice in the same slot, so collisions are vanishingly
// unlikely. If they happen, both rows toggle together, which is
// acceptable degradation.
export function taskKey(t: PlanTask): string {
  // Dated events get the date folded into their identity so two events for
  // the same course/time/weekday in different weeks don't collide. Normal
  // weekly sessions keep the exact legacy 3-part key, so previously persisted
  // `completed` entries (and AI tasks) stay byte-compatible.
  return t.targetDate
    ? `${t.suggestedDay}|${t.suggestedTime}|${t.courseCode}|${t.targetDate}`
    : `${t.suggestedDay}|${t.suggestedTime}|${t.courseCode}`;
}

/** The Sunday a date's week starts on, "YYYY-MM-DD". */
export function weekOf(date: Date): string {
  return dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay()));
}

const WEEK_MARK = "|@";
/** Marks saved before they carried a week count for this one: the week weeks were added. */
const FIRST_MARKED_WEEK = "2026-12-27";
/** Older marks are dropped, so the list does not grow for ever. */
const WEEKS_KEPT = 13;

/**
 * What `completed` holds for a session done in a week. A weekly session comes
 * back every week, so its mark names the week («…|@2027-01-03»); a dated item
 * is done once, under its own key. (Backend: services/workspace.py.)
 */
export function doneKey(t: PlanTask, week: string): string {
  return isDatedEvent(t) ? taskKey(t) : taskKey(t) + WEEK_MARK + week;
}

/** Whether a session was done in the week that starts on `week`. */
export function isTaskDone(completed: Iterable<string>, t: PlanTask, week: string): boolean {
  const marks = completed instanceof Set ? completed : new Set(completed);
  return marks.has(doneKey(t, week)) || (week === FIRST_MARKED_WEEK && marks.has(taskKey(t)));
}

const baseOf = (key: string) => key.split(WEEK_MARK)[0];
const weekIn = (key: string): string | null => key.split(WEEK_MARK)[1] ?? null;

/** A plain weekly key («الأحد|16:00|CS1», as the assistant sends it) means this week. */
function stamped(key: string): string {
  const dated = /\|\d{4}-\d{2}-\d{2}$/.test(key);
  return dated || weekIn(key) ? key : key + WEEK_MARK + weekOf(new Date());
}

/** Drop marks too old to matter. */
function recent(keys: string[]): string[] {
  const now = new Date();
  const oldest = weekOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * WEEKS_KEPT));
  return keys.filter((k) => (weekIn(k) ?? oldest) >= oldest);
}

export function isKeyDone(completed: string[], key: string): boolean {
  const k = stamped(key);
  return completed.includes(k) || (weekIn(k) === FIRST_MARKED_WEEK && completed.includes(baseOf(k)));
}

/** A task is a user-registered dated event when it carries a targetDate. */
export function isDatedEvent(t: PlanTask): boolean {
  return typeof t.targetDate === "string" && t.targetDate.trim().length > 0;
}

// ── Store ─────────────────────────────────────────────────────────────

interface PlanState {
  /** Firebase UID that owns this persisted snapshot; null = untrusted legacy cache. */
  ownerUid: string | null;
  plan: StudyPlan | null;
  model: string | null;
  generatedAt: string | null;
  isGenerating: boolean;
  error: string | null;
  /** What the student has done: doneKey() of each session, with its week. */
  completed: string[];

  generatePlan: (payload: GeneratePlanPayload) => Promise<void>;
  toggleTaskDone: (key: string) => void;
  /** Bulk mark — Sprint-5 Pulse Check uses this to forgive a stretch
   *  of "no activity logged" days in one shot. Keys already present in
   *  `completed` are no-ops; unknown keys are accepted (so the caller
   *  doesn't have to validate against `plan.tasks` first). */
  markTasksDone: (keys: string[]) => void;
  /** Append a single task to the current plan (used by the chat agent's
   *  ADD_TASK client action). Creates a minimal plan shell if none exists. */
  addTask: (task: PlanTask) => void;
  /** Replace a task matched by taskKey(task) === oldKey. Migrates completion
   *  when the synthesized key changes. */
  updateTask: (oldKey: string, updatedTask: PlanTask) => void;
  /** Remove a task and its completion entry. */
  removeTask: (key: string) => void;
  /** The week the student had before the one they took from a proposal; null once there is no way back to it. */
  undo: WeekUndo | null;
  /** Put a proposed week in place of the weekly sessions. Dated items stay. `from`: which proposal it was. */
  adoptWeek: (week: StudyPlan, from: string) => void;
  /** Back to the week before `adoptWeek`. False when the week was changed since: that would lose the change. */
  undoWeek: () => boolean;
  clearPlan: () => void;
  clearError: () => void;
}

interface WeekUndo {
  from: string;
  /** The week as it was taken (weekKeys): while it is still that, it can go back. */
  taken: string;
  before: Pick<PlanState, "plan" | "model" | "generatedAt" | "completed">;
}

/** A plan's weekly sessions, as one string to compare weeks by. */
export function weekKeys(plan: Pick<StudyPlan, "tasks"> | null): string {
  return (plan?.tasks ?? []).filter((t) => !isDatedEvent(t)).map((t) => `${taskKey(t)}|${t.durationMinutes}|${t.title}`).sort().join("\n");
}

/** A new week in place of the current one: what the student registered by date stays, with its marks. */
function replaceWeek(cur: Pick<PlanState, "plan" | "completed">, plan: StudyPlan): Pick<PlanState, "plan" | "completed"> {
  const dated = (cur.plan?.tasks ?? []).filter(isDatedEvent);
  const kept = new Set(dated.map(taskKey));
  const week = weekOf(new Date());
  return {
    plan: { ...plan, tasks: [...plan.tasks.filter((t) => !isDatedEvent(t)), ...dated] },
    // This week starts over with the new sessions; earlier weeks and the dated items keep their marks.
    completed: recent(cur.completed.filter((k) => kept.has(k) || (weekIn(k) ?? week) < week)),
  };
}

export const usePlanStore = create<PlanState>()(
  persist(
    (set, get) => ({
      ownerUid: null,
      plan: null,
      model: null,
      generatedAt: null,
      isGenerating: false,
      error: null,
      completed: [],
      undo: null,

      generatePlan: async (payload) => {
        // Guard rails — the page should pre-validate too, but bail out
        // here as well so we never make an empty API call.
        if (!payload.courses || payload.courses.length === 0) {
          set({
            error:
              "ما عندك مواد مسجّلة. أضف جدولك أول.",
          });
          return;
        }

        // Sprint-5 Bug #14 — Smart Task Rollover.
        // Auto-derive the backlog from the EXISTING plan before we
        // overwrite it: every uncompleted task currently in the store
        // gets injected into the new-plan prompt so the LLM merges
        // last week's missing items into this week's schedule.
        // Done here (rather than at every call site) so the chat agent,
        // the /plan page, and the dashboard rollover modal all benefit.
        const cur = get();
        // A plan carried into a new week has nothing done yet: what last week
        // finished is not backlog, only what it missed.
        const week = weekOf(new Date());
        const lastWeek = weekOf(new Date(parseDay(week).getTime() - 86_400_000));
        const carried = !!cur.generatedAt && weekOf(new Date(cur.generatedAt)) < week;
        const wasDone = (t: PlanTask) => isTaskDone(cur.completed, t, week) || (carried && isTaskDone(cur.completed, t, lastWeek));
        const backlog =
          (cur.plan?.tasks ?? [])
            // Dated events are user-owned, not AI review sessions — never feed
            // them into the regeneration prompt.
            .filter((t) => !isDatedEvent(t))
            .filter((t) => !wasDone(t))
            .map((t) => ({
              title: t.title,
              courseCode: t.courseCode,
              courseName: t.courseName ?? null,
              durationMinutes: t.durationMinutes,
              suggestedDay: t.suggestedDay,
              suggestedTime: t.suggestedTime,
              priority: t.priority,
            }));

        set({ isGenerating: true, error: null });
        try {
          const data = (await api.post("/api/plan/generate-ai", {
            ...payload,
            // Backend ignores empty arrays; safe to always send.
            backlog,
          })) as GeneratePlanApiResponse;

          if (!data?.plan || !Array.isArray(data.plan.tasks)) {
            throw new Error("استجابة غير متوقعة من الخادم.");
          }

          set({
            ...replaceWeek(cur, data.plan),
            model: data.model,
            generatedAt: data.generatedAt,
            undo: null,
            isGenerating: false,
          });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "فشل توليد الخطة. حاول مرة أخرى.";
          set({ error: msg, isGenerating: false });
        }
      },

      toggleTaskDone: (key) => {
        const cur = get().completed;
        const mark = stamped(key);
        const old = weekIn(mark) === FIRST_MARKED_WEEK ? baseOf(mark) : mark;
        set({
          completed: isKeyDone(cur, mark) ? cur.filter((k) => k !== mark && k !== old) : recent([...cur, mark]),
        });
      },

      markTasksDone: (keys) => {
        if (!keys || keys.length === 0) return;
        const cur = get().completed;
        // Set-union dedup; preserves existing order so the UI's
        // "newest first" semantics aren't disturbed for keys already
        // present.
        const merged = Array.from(new Set([...cur, ...keys.map(stamped)]));
        if (merged.length === cur.length) return; // nothing new
        set({ completed: merged });
      },

      addTask: (task) => {
        const cur = get().plan;
        const nextTasks = [...(cur?.tasks ?? []), task];
        set({
          plan: {
            overview: cur?.overview ?? "خطة مبنية يدوياً عبر المساعد الذكي.",
            tasks: nextTasks,
            dailySummary: cur?.dailySummary ?? [],
          },
        });
      },

      updateTask: (oldKey, updatedTask) => {
        const cur = get().plan;
        if (!cur) return;
        const idx = cur.tasks.findIndex((t) => taskKey(t) === oldKey);
        if (idx < 0) return;
        const nextTasks = cur.tasks.slice();
        nextTasks[idx] = updatedTask;
        const newKey = taskKey(updatedTask);
        // Its marks move with it. Between weekly and dated they would mean
        // something else, so there they are dropped.
        const sameKind = isDatedEvent(cur.tasks[idx]) === isDatedEvent(updatedTask);
        const nextCompleted = get().completed.flatMap((k) => (baseOf(k) !== oldKey ? [k] : sameKind ? [newKey + k.slice(oldKey.length)] : []));
        set({
          plan: { ...cur, tasks: nextTasks },
          completed: nextCompleted,
        });
      },

      removeTask: (key) => {
        const cur = get().plan;
        if (!cur) return;
        set({
          plan: {
            ...cur,
            tasks: cur.tasks.filter((t) => taskKey(t) !== key),
          },
          completed: get().completed.filter((k) => baseOf(k) !== key),
        });
      },

      adoptWeek: (week, from) => {
        const { plan, model, generatedAt, completed } = get();
        const next = replaceWeek({ plan, completed }, week);
        set({
          ...next,
          model: "agent",
          generatedAt: new Date().toISOString(),
          undo: { from, taken: weekKeys(next.plan), before: { plan, model, generatedAt, completed } },
        });
      },

      undoWeek: () => {
        const { undo, plan, completed } = get();
        if (!undo || weekKeys(plan) !== undo.taken) return false;
        // what was registered by date since then is not part of the week: it stays
        const dated = (plan?.tasks ?? []).filter(isDatedEvent);
        const datedKeys = new Set(dated.map(taskKey));
        const had = undo.before.plan ?? { overview: "", tasks: [], dailySummary: [] };
        set({
          // an empty plan rather than none: only a plan reaches the account (lib/firebase/sync.ts)
          plan: { ...had, tasks: [...had.tasks.filter((t) => !isDatedEvent(t)), ...dated] },
          model: undo.before.model,
          generatedAt: undo.before.generatedAt,
          completed: [...undo.before.completed.filter((k) => !/\|\d{4}-\d{2}-\d{2}$/.test(k)), ...completed.filter((k) => datedKeys.has(k))],
          undo: null,
        });
        return true;
      },

      clearPlan: () =>
        set({
          undo: null,
          ownerUid: null,
          plan: null,
          model: null,
          generatedAt: null,
          completed: [],
          error: null,
        }),

      clearError: () => set({ error: null }),
    }),
    {
      name: "uqu_ai_plan_v1",
      partialize: (s) => ({
        ownerUid: s.ownerUid,
        plan: s.plan,
        model: s.model,
        generatedAt: s.generatedAt,
        completed: s.completed,
      }),
    },
  ),
);
