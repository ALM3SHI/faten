import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { buildAgenda, nextUp } from "@/lib/agenda";
import { courseShares } from "@/lib/plan-week";
import { api } from "@/lib/api";
import { doneKey, isTaskDone, taskKey, usePlanStore, weekOf, type PlanTask } from "@/store/planStore";

const SUN = new Date(2027, 0, 3);
const TUE = new Date(2027, 0, 5, 12);
const task = (over: Partial<PlanTask> = {}): PlanTask => ({ title: "مراجعة", courseCode: "CS1", durationMinutes: 50, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "", ...over });
const later = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12);
const store = () => usePlanStore.getState();
const agendaDone = (date: Date, tasks: PlanTask[], completed: string[]) => buildAgenda(date, { schedule: [], tasks, completed, exams: [] }).map((i) => i.kind === "task" && i.done);

beforeEach(() => {
  vi.useFakeTimers({ now: TUE });
  usePlanStore.setState({ plan: { overview: "", tasks: [task(), task({ courseCode: "CS2", suggestedDay: "الأربعاء" })], dailySummary: [] }, completed: [], generatedAt: TUE.toISOString(), model: "m" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a weekly session is done for its own week", () => {
  it("ticked this week, open again next week, and still done when looking back", () => {
    store().toggleTaskDone(taskKey(task()));
    const { completed } = store();
    expect(completed).toEqual(["الأحد|16:00|CS1|@2027-01-03"]);
    expect(agendaDone(SUN, [task()], completed)).toEqual([true]);
    expect(agendaDone(later(SUN, 7), [task()], completed)).toEqual([false]);
  });

  it("weeks run from Sunday to Saturday", () => {
    expect(weekOf(new Date(2027, 0, 2, 23, 59))).toBe("2026-12-27");
    expect(weekOf(SUN)).toBe("2027-01-03");
    expect(weekOf(new Date(2027, 0, 9))).toBe("2027-01-03");
  });

  it("the day's own key ticks and unticks that week only", () => {
    const item = buildAgenda(later(SUN, 7), { schedule: [], tasks: [task()], completed: [], exams: [] })[0];
    const key = item.kind === "task" ? item.key : "";
    store().toggleTaskDone(taskKey(task()));
    store().toggleTaskDone(key);
    expect(store().completed).toHaveLength(2);
    store().toggleTaskDone(key);
    expect(store().completed).toEqual(["الأحد|16:00|CS1|@2027-01-03"]);
  });

  it("on Saturday, «التالي» finds tomorrow's session though last Sunday's was done", () => {
    const completed = [doneKey(task(), "2027-01-03")];
    expect(nextUp(new Date(2027, 0, 9, 12), { schedule: [], tasks: [task()], completed, exams: [] })?.dayOffset).toBe(1);
  });

  it("the course's share counts this week", () => {
    const completed = [doneKey(task(), "2026-12-27")];
    expect(courseShares([], [task()], completed)[0].doneMin).toBe(0);
    expect(courseShares([], [task()], [doneKey(task(), "2027-01-03")])[0].doneMin).toBe(50);
  });

  it("a dated item stays done", () => {
    const t = task({ targetDate: "2027-01-03" });
    expect(doneKey(t, "2027-01-10")).toBe(taskKey(t));
    expect(isTaskDone([taskKey(t)], t, "2027-01-10")).toBe(true);
  });
});

describe("marks made before weeks were kept", () => {
  const old = [taskKey(task())];
  it("count for the week of the change only, and can be taken off", () => {
    expect(isTaskDone(old, task(), "2026-12-27")).toBe(true);
    expect(isTaskDone(old, task(), "2027-01-03")).toBe(false);
    vi.setSystemTime(new Date(2026, 11, 30));
    usePlanStore.setState({ completed: old });
    store().toggleTaskDone(taskKey(task()));
    expect(store().completed).toEqual([]);
  });
});

describe("changing the plan keeps what was done", () => {
  it("moving a session moves its marks, removing it removes them", () => {
    usePlanStore.setState({ completed: [doneKey(task(), "2026-12-27"), doneKey(task(), "2027-01-03")] });
    const moved = task({ suggestedTime: "18:00" });
    store().updateTask(taskKey(task()), moved);
    expect(store().completed).toEqual([doneKey(moved, "2026-12-27"), doneKey(moved, "2027-01-03")]);
    store().removeTask(taskKey(moved));
    expect(store().completed).toEqual([]);
  });

  const rebuild = async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ plan: { overview: "", tasks: [task()], dailySummary: [] }, model: "m", generatedAt: "" });
    await store().generatePlan({ courses: [{ code: "CS1", name: "x", creditHours: 3 }], schedule: [], preferences: {} as never });
    return (post.mock.calls[0][1] as { backlog: PlanTask[] }).backlog.map((t) => t.courseCode);
  };

  it("rebuilding clears this week's marks and keeps earlier weeks'", async () => {
    const before = doneKey(task(), "2026-12-27");
    usePlanStore.setState({ completed: [before, doneKey(task(), "2027-01-03")] });
    expect(await rebuild()).toEqual(["CS2"]);
    expect(store().completed).toEqual([before]);
  });

  it("rebuilding at the start of a new week carries over only what last week missed", async () => {
    usePlanStore.setState({ generatedAt: new Date(2026, 11, 29).toISOString(), completed: [doneKey(task(), "2026-12-27")] });
    expect(await rebuild()).toEqual(["CS2"]);
  });

  it("marks older than three months are dropped as new ones are made", () => {
    usePlanStore.setState({ completed: [doneKey(task(), "2026-09-06"), doneKey(task(), "2026-12-27")] });
    store().toggleTaskDone(taskKey(task()));
    expect(store().completed).toEqual([doneKey(task(), "2026-12-27"), doneKey(task(), "2027-01-03")]);
  });
});
