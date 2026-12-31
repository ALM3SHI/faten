import { describe, expect, it } from "vitest";
import { blocksOf, courseShares, dayLoad, hoursShown, weekPlan } from "@/lib/plan-week";
import { weekDates } from "@/lib/agenda";
import type { PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

const THU = new Date(2026, 9, 15);
const task = (over: Partial<PlanTask>): PlanTask => ({
  title: "مراجعة", courseCode: "CS2301", courseName: "هياكل البيانات", durationMinutes: 60,
  suggestedDay: "الخميس", suggestedTime: "14:00", priority: "medium", reason: "", ...over,
});
const lecture: ScheduleSlot = {
  course_code: "CS2301", course_name: "هياكل البيانات", day: "الخميس", start_time: "10:00", end_time: "11:40", type: "نظري",
};

describe("plan week", () => {
  it("adds lecture and study minutes of a day, done and not", () => {
    const tasks = [
      task({}),
      task({ suggestedTime: "20:00", durationMinutes: 45, courseCode: "CS3601" }),
      task({ suggestedTime: "16:00", targetDate: "2026-10-15", taskType: "exam" }),
    ];
    const [, , , , thu] = weekPlan(weekDates(THU), { schedule: [lecture], tasks, completed: ["الخميس|14:00|CS2301|@2026-10-11"], exams: [] });
    expect(thu.load.lectureMin).toBe(100);
    expect(thu.load.studyMin).toBe(105);
    expect(thu.load.doneMin).toBe(60);
    expect(thu.load.sessions.map((s) => s.code)).toEqual(["CS2301", "CS3601"]);
    expect(dayLoad([]).studyMin).toBe(0);
  });

  it("shares the week's study time by course, keeping courses with no session", () => {
    const rows = courseShares(
      [{ code: "CS2301", name: "هياكل البيانات" }, { code: "ST2101", name: "الإحصاء" }],
      [task({}), task({ suggestedDay: "الأحد" }), task({ courseCode: "CS3601", courseName: "الشبكات", durationMinutes: 30 }), task({ targetDate: "2026-10-20", courseCode: "ST2101" })],
      ["الأحد|14:00|CS2301"],
    );
    expect(rows.map((r) => [r.code, r.sessions, r.plannedMin, r.doneMin])).toEqual([
      ["CS2301", 2, 120, 60],
      ["CS3601", 1, 30, 0],
      ["ST2101", 0, 0, 0],
    ]);
  });

  it("a session moved in its week counts once, where it now stands", () => {
    const moved = { ...task({ suggestedDay: "الجمعة", suggestedTime: "20:00", targetDate: "2026-10-16", taskType: "study" }), movedFrom: "الخميس|14:00|CS2301|@2026-10-11" };
    const week = weekPlan(weekDates(THU), { schedule: [], tasks: [task({}), moved], completed: [], exams: [] });
    expect(week.map((d) => d.load.studyMin)).toEqual([0, 0, 0, 0, 0, 60, 0]);
    // and next week it is back at its own hour
    const next = weekPlan(weekDates(new Date(2026, 9, 22)), { schedule: [], tasks: [task({}), moved], completed: [], exams: [] });
    expect(next.map((d) => d.load.studyMin)).toEqual([0, 0, 0, 0, 60, 0, 0]);
  });

  it("puts everything that has an hour on one clock, an exam among them", () => {
    const exam = { id: "e", subject: "x", course_code: null, date: "2026-10-15", time: "19:00", duration_minutes: 120, location: null, exam_type: "final" as const, notes: "", done: false };
    const week = weekPlan(weekDates(THU), { schedule: [lecture], tasks: [task({}), task({ suggestedTime: "16:00", targetDate: "2026-10-15", taskType: "quiz" })], completed: ["الخميس|14:00|CS2301|@2026-10-11"], exams: [exam] });
    const days = week.map((d) => blocksOf(d.items));
    expect(days[4].map((b) => [b.kind, b.start, b.end, b.done])).toEqual([["lecture", 600, 700, false], ["study", 840, 900, true], ["date", 960, 1020, false], ["exam", 1140, 1260, false]]);
    expect(hoursShown(days)).toEqual({ from: 480, to: 1320, lines: [480, 720, 960, 1200] });
    expect(hoursShown([[], []])).toEqual({ from: 480, to: 1080, lines: [480, 600, 720, 840, 960, 1080] });
    // a review with no hour is not drawn at one
    expect(blocksOf([{ kind: "task", start: 900, end: 960, task: task({}), key: "k", done: false, open: true }])).toEqual([]);
  });
});
