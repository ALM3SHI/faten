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
  it("suggests at most three, and nothing asked already", () => {
    const steps = [{ tool: "search_regulations" }, { tool: "get_attendance_status" }];
    const first = followUps(steps, []);
    expect(first).toHaveLength(3);
    expect(followUps(steps, [first[0]])).not.toContain(first[0]);
  });
});
