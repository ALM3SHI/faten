import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlanTask } from "@/store/planStore";
import { dayKey } from "@/lib/day";
import { getFocusDurationSeconds } from "@/lib/pomodoro";

type TimerState = "idle" | "running" | "paused";

/**
 * Timer mode. After every focus session the page switches to shortBreak
 * (or longBreak every 4th). The student can also switch by hand.
 */
export type PomodoroMode = "focus" | "shortBreak" | "longBreak";

/** What the session is for: set by «ابدأ» on a study session, null for a free one. */
export interface ActiveTask {
  title: string;
  courseCode: string;
  courseName?: string | null;
  durationMinutes: number;
  /** The session's key (lib/study-session.ts) — lets the page mark it done. */
  planTaskKey?: string;
  /** The lecture it was opened on; none = the focus timer. */
  lectureId?: string;
}

/** A period that ran to its end. */
export interface FinishedPeriod {
  mode: PomodoroMode;
  task: ActiveTask | null;
  minutes: number;
  /** When it ended, which may be long before the page was looked at again. */
  endedAt: number;
}

interface PomodoroState {
  completedSessions: number;
  /** Consecutive days with focus sessions (from GET /api/pomodoro/stats). */
  currentStreak: number;
  /** Hydrate today's completed focus count from GET /api/pomodoro/stats. */
  setCompletedSessions: (n: number) => void;
  setCurrentStreak: (n: number) => void;

  /** Seconds left while it is not running; null = the mode's own length (the student's preference). */
  timeLeft: number | null;
  /** Seconds the period was set to, for its progress and what is logged. */
  length: number | null;
  /**
   * The moment it ends, while it runs. The time left is always worked out from
   * it: a page that slept, was closed or was left for another one counts right.
   */
  endsAt: number | null;
  timerState: TimerState;
  mode: PomodoroMode;
  activeTask: ActiveTask | null;
  muted: boolean;
  /** Whose timer this is, and the day it was last touched. */
  ownerUid: string | null;
  day: string | null;

  /** Set a length; the clock stops on it. null = the mode's own. */
  setTimeLeft: (seconds: number | null) => void;
  setTimerState: (state: TimerState) => void;
  setMode: (mode: PomodoroMode) => void;
  setActiveTask: (task: ActiveTask | null) => void;
  setMuted: (muted: boolean) => void;
  /** Pull a session in with its key, ready to start. */
  startTaskFromPlan: (task: PlanTask, planTaskKey: string, lectureId?: string) => void;
  /** Close a period whose end has passed and set up the next one; null when none has. */
  finish: (now?: number) => FinishedPeriod | null;
  /** Another account signed in on this device. */
  resetTimer: (uid: string) => void;
}

/** Seconds from now until the end, never under zero. */
export const secondsLeft = (endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - now) / 1000));

const STILL = { timeLeft: null, length: null, endsAt: null, timerState: "idle" as const };
const today = () => dayKey(new Date());

export const usePomodoroStore = create<PomodoroState>()(
  persist(
    (set, get) => ({
      completedSessions: 0,
      currentStreak: 0,
      setCompletedSessions: (n) => set({ completedSessions: Math.max(0, n) }),
      setCurrentStreak: (n) => set({ currentStreak: Math.max(0, n) }),

      ...STILL,
      mode: "focus",
      activeTask: null,
      muted: false,
      ownerUid: null,
      day: null,

      setTimeLeft: (seconds) => set({ timeLeft: seconds, length: seconds, endsAt: null, timerState: "idle", day: today() }),
      setTimerState: (state) => {
        const s = get();
        const now = Date.now();
        if (state === "running") {
          if (s.timerState !== "running" && s.timeLeft) set({ timerState: "running", endsAt: now + s.timeLeft * 1000, day: today() });
          return;
        }
        set({ timerState: state, endsAt: null, timeLeft: s.endsAt === null ? s.timeLeft : secondsLeft(s.endsAt, now) });
      },
      setMode: (mode) => set({ mode, ...STILL }),
      setActiveTask: (task) => set({ activeTask: task, day: today() }),
      setMuted: (muted) => set({ muted }),
      startTaskFromPlan: (task, planTaskKey, lectureId) => {
        const seconds = getFocusDurationSeconds(task.durationMinutes);
        set({
          activeTask: { title: task.title, courseCode: task.courseCode, courseName: task.courseName ?? null, durationMinutes: task.durationMinutes, planTaskKey, lectureId },
          timeLeft: seconds,
          length: seconds,
          endsAt: null,
          timerState: "idle",
          // always a focus session, even if the timer was left on a break
          mode: "focus",
          day: today(),
        });
      },
      finish: (now = Date.now()) => {
        const s = get();
        if (s.timerState !== "running" || s.endsAt === null || s.endsAt > now) return null;
        const focus = s.mode === "focus";
        // only what ended today is one of today's sessions
        const sessions = s.completedSessions + (focus && dayKey(new Date(s.endsAt)) === dayKey(new Date(now)) ? 1 : 0);
        set({
          ...STILL,
          completedSessions: sessions,
          mode: !focus ? "focus" : sessions > 0 && sessions % 4 === 0 ? "longBreak" : "shortBreak",
          activeTask: focus ? null : s.activeTask,
        });
        return { mode: s.mode, task: focus ? s.activeTask : null, minutes: Math.max(1, Math.round((s.length ?? 0) / 60)), endedAt: s.endsAt };
      },
      resetTimer: (uid) => set({ ...STILL, mode: "focus", activeTask: null, ownerUid: uid }),
    }),
    {
      name: "uqu_focus_v1",
      partialize: ({ timeLeft, length, endsAt, timerState, mode, activeTask, muted, ownerUid, day }) => ({ timeLeft, length, endsAt, timerState, mode, activeTask, muted, ownerUid, day }),
      merge: (saved, current) => {
        const s = { ...current, ...(saved as Partial<PomodoroState> | undefined) };
        // a session opened on another day and never finished is not today's; one that was running is settled first
        return s.timerState !== "running" && s.day !== null && s.day !== today() ? { ...s, ...STILL, mode: "focus", activeTask: null } : s;
      },
    },
  ),
);
