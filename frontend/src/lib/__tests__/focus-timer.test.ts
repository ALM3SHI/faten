import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const START = new Date(2026, 10, 15, 12, 10);
const saved = new Map<string, string>();
vi.stubGlobal("window", { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } });
const { secondsLeft, usePomodoroStore } = await import("@/store/pomodoroStore");
const s = () => usePomodoroStore.getState();
const after = (min: number) => vi.setSystemTime(new Date(START.getTime() + min * 60_000));

beforeEach(() => {
  vi.useFakeTimers({ now: START });
  saved.clear();
  usePomodoroStore.setState({ ...usePomodoroStore.getInitialState(), completedSessions: 0 });
});
afterEach(() => vi.useRealTimers());

describe("the focus timer", () => {
  it("counts the time that passed, whatever the page was doing", () => {
    s().setTimeLeft(25 * 60);
    s().setTimerState("running");
    after(10);
    expect(secondsLeft(s().endsAt!, Date.now())).toBe(15 * 60);
    expect(s().finish()).toBeNull();
    s().setTimerState("paused");
    after(20); // a pause does not run
    expect(s()).toMatchObject({ timeLeft: 15 * 60, length: 25 * 60, endsAt: null });
    s().setTimerState("running");
    expect(secondsLeft(s().endsAt!, Date.now())).toBe(15 * 60);
  });

  it("settles once, with the time it ended at and the length that was set", () => {
    s().startTaskFromPlan({ title: "مراجعة", courseCode: "A", durationMinutes: 45, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "" }, "k");
    s().setTimerState("running");
    after(180);
    expect(s().finish()).toMatchObject({ mode: "focus", minutes: 45, endedAt: START.getTime() + 45 * 60_000, task: { planTaskKey: "k" } });
    expect(s().finish()).toBeNull();
    expect(s()).toMatchObject({ mode: "shortBreak", timerState: "idle", completedSessions: 1, activeTask: null, timeLeft: null });
  });

  it("every fourth session earns the long break, and one that ended yesterday is not today's", () => {
    usePomodoroStore.setState({ completedSessions: 3 });
    s().setTimeLeft(1500);
    s().setTimerState("running");
    after(26);
    s().finish();
    expect(s()).toMatchObject({ mode: "longBreak", completedSessions: 4 });
    usePomodoroStore.setState({ completedSessions: 0 });
    s().setMode("focus");
    s().setTimeLeft(1500);
    s().setTimerState("running");
    after(24 * 60);
    expect(s().finish()).not.toBeNull();
    expect(s().completedSessions).toBe(0);
  });

  it("comes back after a reload while it runs; one left idle on another day does not", async () => {
    s().setTimeLeft(1500);
    s().setTimerState("running");
    const kept = saved.get("uqu_focus_v1")!;
    usePomodoroStore.setState({ timerState: "idle", endsAt: null, timeLeft: null });
    saved.set("uqu_focus_v1", kept);
    after(5);
    await usePomodoroStore.persist.rehydrate();
    expect(secondsLeft(s().endsAt!, Date.now())).toBe(20 * 60);
    s().setActiveTask({ title: "x", courseCode: "", durationMinutes: 25 });
    s().setTimerState("paused");
    after(24 * 60);
    await usePomodoroStore.persist.rehydrate();
    expect(s()).toMatchObject({ activeTask: null, timeLeft: null });
  });
});
