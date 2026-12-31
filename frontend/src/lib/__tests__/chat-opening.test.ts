import { describe, expect, it } from "vitest";
import { askChat } from "@/lib/ask-chat";
import { openers } from "@/lib/chat-opening";
import type { Situation } from "@/lib/companion";

const S: Situation = { path: "/chat", ready: true, hour: 10, hasRecord: true, hasSchedule: true, lecture: null, lecturesLeft: 0, ended: null, exam: null, exams: 1, absence: null, missed: 0, sessionsToday: 0, hasPlan: true, focusing: false, gpa: 3, target: 3.5, here: new Set() } as unknown as Situation;

describe("how the chat opens", () => {
  it("asks what presses now, three at most", () => {
    const q = openers({ ...S, exam: { subject: "الشبكات", days: 4, studied: false }, ended: { code: "C", name: "الذكاء", day: "2026-11-15" } } as Situation);
    expect(q).toHaveLength(3);
    expect(q).toContain("سوّ لي خطة لاختبار الشبكات");
    expect(q).toContain("سجّل غيابي اليوم في الذكاء");
  });
  it("offers only what he has the data for", () => {
    expect(openers({ ...S, hasRecord: false, hasSchedule: false })).toEqual([]);
    expect(openers({ ...S, ready: false })).toEqual([]);
    expect(openers({ ...S, hasRecord: false }).join()).not.toContain("سجلي");
  });
  it("a question handed over is asked once", () => {
    askChat.hand(" وش عندي بكرة؟ ");
    expect(askChat.take()).toBe("وش عندي بكرة؟");
    expect(askChat.take()).toBeNull();
  });
});
