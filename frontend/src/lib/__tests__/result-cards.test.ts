import { beforeEach, describe, expect, it } from "vitest";
import { applyClientActions } from "@/lib/chat-client-actions";
import { cardsOf } from "@/lib/result-cards";
import { taskKey, usePlanStore, weekKeys, type PlanTask } from "@/store/planStore";
import { useProfileStore } from "@/store/profileStore";

const status = { total_lectures: 28, excused: 0, unexcused: 3, max_unexcused: 4, max_total: 7, remaining_unexcused: 1, level: "warning" };
const task = (over: Partial<PlanTask> = {}): PlanTask => ({ title: "مراجعة الشبكات", courseCode: "CS1", courseName: "الشبكات", durationMinutes: 60, suggestedDay: "الأحد", suggestedTime: "18:00", priority: "medium", reason: "", ...over });
const absence = { tool: "record_absence", result: { success: true, recorded: { course: "الشبكات", code: "CS1", id: "a1", date: "2026-11-15", excused: false }, status: { code: "CS1", name: "الشبكات", ...status } } };
const day = { tool: "get_day_schedule", result: { success: true, date: "2026-11-16", weekday: "الإثنين", lectures: [{ course: "الذكاء", start: "08:00", end: "09:15", room: "12", location: "C / 12", prayer_during: [] }] } };
const week = (tasks: PlanTask[], replaces = 0) => ({ tool: "create_study_plan", result: { success: true, proposed: true, plan: { overview: "", tasks, dailySummary: [] }, sessions: tasks.length, replaces } });

describe("the cards of an answer", () => {
  it("shows what was done, and not what was only read on the way", () => {
    expect(cardsOf([day, absence]).map((c) => c.kind)).toEqual(["absence"]);
    expect(cardsOf([day]).map((c) => c.kind)).toEqual(["day"]);
  });
  it("has none for what failed, what is empty, or an old plan that was saved and not proposed", () => {
    expect(cardsOf([{ ...absence, result: { ...absence.result, success: false } }])).toEqual([]);
    expect(cardsOf([{ tool: "get_day_schedule", result: { success: true, date: "2026-11-16", lectures: [] } }])).toEqual([]);
    expect(cardsOf([{ tool: "create_study_plan", result: { success: true, id: "current", tasks_count: 5 } }])).toEqual([]);
    expect(cardsOf([{ tool: "get_attendance_status", result: null }, {}])).toEqual([]);
    expect(cardsOf(undefined)).toEqual([]);
  });
  it("puts the course nearest the limit first and leaves out the ones never missed", () => {
    const [c] = cardsOf([{ tool: "get_attendance_status", result: { success: true, courses: [
      { code: "A", name: "أ", ...status, unexcused: 0, remaining_unexcused: 4, level: "safe" },
      { code: "B", name: "ب", ...status },
      { code: "C", name: "ج", ...status, unexcused: 4, remaining_unexcused: 0, level: "danger" },
    ] } }]);
    expect(c.kind === "left" && c.rows.map((r) => r.code)).toEqual(["C", "B"]);
  });
  it("keeps only the last week proposed", () => {
    const cards = cardsOf([week([task()]), week([task({ suggestedTime: "20:00" })])]);
    expect(cards).toHaveLength(1);
    expect(cards[0].kind === "week" && cards[0].plan.tasks[0].suggestedTime).toBe("20:00");
  });
  it("remembers what a change made in the browser replaced", () => {
    useProfileStore.getState().setGoals({ targetGpa: 3.5 });
    const sent = { type: "UPDATE_TARGET_GPA", payload: { target: 3.9 } };
    const log = [{ tool: "emit_client_action", result: { success: true, client_action: sent } as Record<string, unknown> }];
    applyClientActions([sent], log);
    expect(cardsOf(log)).toEqual([{ kind: "goal", target: 3.9, before: 3.5 }]);
  });
});

describe("a proposed week", () => {
  const mine = task({ title: "حقي", courseCode: "CS9", suggestedDay: "الثلاثاء" });
  const dated = task({ title: "تسليم", courseCode: "CS2", targetDate: "2026-12-01" });
  const later = task({ title: "موعد جديد", courseCode: "CS3", targetDate: "2026-12-05" });
  const start = { plan: { overview: "خطتي", tasks: [mine, dated], dailySummary: [] }, model: "m", generatedAt: "2026-11-01T00:00:00Z", completed: ["old"], undo: null };
  beforeEach(() => usePlanStore.setState(start));
  const s = () => usePlanStore.getState();
  const offered = { overview: "", tasks: [task()], dailySummary: [] };

  it("touches nothing until it is taken, keeps the dated items, and goes back exactly", () => {
    s().toggleTaskDone(taskKey(mine));
    const before = { plan: s().plan, completed: s().completed, generatedAt: s().generatedAt, model: s().model };
    cardsOf([week([task()], 1)]);
    expect(s().plan).toBe(before.plan);

    s().adoptWeek(offered, "x");
    expect(s().plan?.tasks.map((t) => t.title)).toEqual(["مراجعة الشبكات", "تسليم"]);
    expect(s().undoWeek()).toBe(true);
    expect({ plan: s().plan, completed: s().completed, generatedAt: s().generatedAt, model: s().model }).toEqual(before);
    expect(s().undoWeek()).toBe(false);
  });
  it("keeps what was registered by date since, and does not undo over a changed week", () => {
    s().adoptWeek(offered, "x");
    s().addTask(later);
    expect(s().undoWeek()).toBe(true);
    expect(s().plan?.tasks.map((t) => t.title)).toEqual(["حقي", "تسليم", "موعد جديد"]);

    s().adoptWeek(offered, "x");
    s().addTask(task({ suggestedDay: "الخميس" }));
    const now = weekKeys(s().plan);
    expect(s().undoWeek()).toBe(false);
    expect(weekKeys(s().plan)).toBe(now);
  });
  it("goes back to an empty week when there was none, so the account hears of it", () => {
    usePlanStore.setState({ ...start, plan: null, completed: [], generatedAt: null });
    s().adoptWeek(offered, "x");
    s().undoWeek();
    expect(s().plan).toEqual({ overview: "", tasks: [], dailySummary: [] });
  });
});
