import { beforeEach, describe, expect, it } from "vitest";
import { hasSavedCopy, holdEdits } from "@/lib/held-edits";
import { usePlanStore, type PlanTask } from "@/store/planStore";
import { useScheduleStore, type ScheduleSlot } from "@/store/scheduleStore";
import { useChatHistoryStore, type ChatThread } from "@/store/chatHistoryStore";

const task = (title: string) => ({ title, courseCode: "CS1", courseName: "", durationMinutes: 50, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "" }) as PlanTask;
const week = (...titles: string[]) => ({ overview: "", dailySummary: [], tasks: titles.map(task) });
const slot = { course_code: "CS1", course_name: "شبكات", day: "الأحد", start_time: "08:00", end_time: "09:40", type: "نظري" } as ScheduleSlot;
const thread = (id: string, updatedAt: string) => ({ id, title: id, preview: "", createdAt: updatedAt, updatedAt, conversationId: null, messages: [] }) as ChatThread;

beforeEach(() => {
  usePlanStore.setState({ plan: week("أ"), model: null, generatedAt: "1", completed: [] });
  useScheduleStore.setState({ schedule: [slot], lastUpdated: "2026-10-01" });
  useChatHistoryStore.setState({ threads: [thread("old", "2026-10-01")], activeId: null });
});

describe("what is changed while the account is on its way", () => {
  it("knows when this device has something to show", () => {
    expect(hasSavedCopy()).toBe(true);
    usePlanStore.setState({ plan: null });
    useScheduleStore.setState({ schedule: [] });
    expect(hasSavedCopy()).toBe(false);
  });

  it("a finished session stays finished when the account brings the week as it was", () => {
    const held = holdEdits();
    usePlanStore.setState({ completed: ["k"] });
    held.now();
    usePlanStore.setState({ plan: week("أ"), completed: [] });
    expect(held.settle()).toEqual([]);
    expect(usePlanStore.getState().completed).toEqual(["k"]);
  });

  it("nothing changed: the account's copy stays, also when it is newer", () => {
    const held = holdEdits();
    held.now();
    usePlanStore.setState({ plan: week("ب"), completed: ["x"] });
    expect(held.settle()).toEqual([]);
    expect(usePlanStore.getState().plan?.tasks[0].title).toBe("ب");
  });

  it("changed here and on another device: the account's stays, and it is said", () => {
    const held = holdEdits();
    useScheduleStore.setState({ schedule: [], lastUpdated: "2026-10-03" });
    held.now();
    useScheduleStore.setState({ schedule: [slot, slot], lastUpdated: "2026-10-02" });
    expect(held.settle()).toEqual(["جدولك"]);
    expect(useScheduleStore.getState().schedule).toHaveLength(2);
  });

  it("a conversation begun meanwhile is kept, and stays open", () => {
    const held = holdEdits();
    useChatHistoryStore.setState((s) => ({ threads: [thread("new", "2026-10-05"), ...s.threads], activeId: "new" }));
    held.now();
    useChatHistoryStore.setState({ threads: [thread("far", "2026-10-04"), thread("old", "2026-10-01")], activeId: null });
    held.settle();
    const s = useChatHistoryStore.getState();
    expect([s.threads.map((t) => t.id), s.activeId]).toEqual([["new", "far", "old"], "new"]);
  });
});
