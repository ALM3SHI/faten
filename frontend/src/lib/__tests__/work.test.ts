import { describe, expect, it } from "vitest";
import { followUps, isWork, jobOf, stepsOf } from "@/lib/work";

describe("work", () => {
  it("keeps what really ran: once each, without what failed or what the app does", () => {
    const steps = stepsOf([
      { tool: "search_regulations", args: { query: "الغياب" }, result: { success: true } },
      { tool: "search_regulations", args: { query: "الغياب" }, result: { success: true } },
      { tool: "get_attendance_status", args: {}, result: { success: false } },
      { tool: "emit_client_action", args: {}, result: { success: true } },
      { tool: "get_day_schedule", args: { day: "tomorrow" }, result: { success: true } },
    ]);
    expect(steps).toEqual([{ tool: "search_regulations", about: "الغياب" }, { tool: "get_day_schedule" }]);
    expect(stepsOf(undefined)).toEqual([]);
  });
  it("has words and hands for a tool it does not know", () => {
    expect(jobOf("something_new").doing).toBe("أشتغل على طلبك");
    expect(isWork("__reset__")).toBe(false);
  });
  it("asks on from what was found: two at most, nothing asked already", () => {
    const exams = [{ tool: "get_upcoming_exams", args: {}, result: { success: true, exams: [{ id: "e", subject: "الشبكات", date: "2026-12-01" }] } }];
    expect(followUps(exams, [])).toEqual(["سوّ لي خطة لاختبار الشبكات"]);
    expect(followUps(exams, ["سوّ لي خطة لاختبار الشبكات"])).toEqual([]);
    expect(followUps([{ tool: "search_regulations", args: {}, result: { success: true } }, { tool: "get_calendar_info", args: {}, result: { success: true } }], [])).toHaveLength(2);
  });
  it("does not ask what the answer just said", () => {
    const row = { code: "C", name: "الشبكات", remaining_unexcused: 3, unexcused: 1, max_unexcused: 4, level: "safe" };
    expect(followUps([{ tool: "record_absence", args: {}, result: { success: true, recorded: { course: "الشبكات", code: "C", id: "1", date: "2026-11-15" }, status: row } }], [])).toEqual([]);
  });
});
