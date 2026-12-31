import { describe, expect, it } from "vitest";
import { brief, pick, thoughts, unasked, type Situation } from "@/lib/companion";

const calm: Situation = {
  path: "/dashboard", ready: true, hour: 10, hasRecord: true, hasSchedule: true, lecture: null, lecturesLeft: 0, exam: { subject: "قواعد البيانات", days: 20, studied: false }, exams: 1,
  absence: null, missed: 0, sessionsToday: 0, hasPlan: true, focusing: false, gpa: 3.6, target: 3.75, here: new Set(),
};
const ids = (s: Partial<Situation>) => thoughts({ ...calm, ...s }).map((h) => h.id);
const NOW = 1_800_000_000_000;

describe("فطن's mind", () => {
  it("has nothing to say on a calm day", () => {
    expect(ids({})).toEqual([]);
    expect(ids({ ready: false })).toEqual([]);
  });

  it("puts what costs most first", () => {
    const all = thoughts({ ...calm, lecture: { name: "الشبكات", inMin: 20, room: "B-112", roomHref: "/locations" }, exam: { subject: "أمن", days: 1, studied: false }, absence: { name: "الشبكات", remaining: 0, over: false }, missed: 3 });
    expect(all.map((h) => h.weight)).toEqual(["must", "must", "must", "useful"]);
    expect(all[0].text).toBe("محاضرة الشبكات بعد 20 دقيقة، قاعة \u2066B\u2011112\u2069. تبغى تعرف الطريق؟");
  });

  it("points at a thing only when it is on the page, and otherwise knows the way", () => {
    const [away] = thoughts({ ...calm, hasPlan: false });
    expect([away.at, away.go]).toEqual([undefined, "/time"]);
    const [here] = thoughts({ ...calm, hasPlan: false, path: "/time", here: new Set(["build-week"]) });
    expect(here.at).toBe("build-week");
  });

  it("asks a new student for the record before anything else", () => {
    expect(ids({ hasRecord: false, hasSchedule: false, hasPlan: false, exams: 0, exam: null })[0]).toBe("start-schedule");
  });

  it("does not repeat what was waved away until its time", () => {
    const all = thoughts({ ...calm, missed: 2 });
    expect(pick(all, { said: {} }, NOW)?.id).toBe("missed");
    expect(pick(all, { said: { missed: NOW - 3_600_000 } }, NOW)).toBeNull();
    expect(pick(all, { said: { missed: NOW - 31 * 3_600_000 } }, NOW)?.id).toBe("missed");
  });

  it("sent away, comes back only for a must", () => {
    expect(pick(thoughts({ ...calm, missed: 4 }), { said: {} }, NOW, ["must"])).toBeNull();
    expect(pick(thoughts({ ...calm, exam: { subject: "أمن", days: 0, studied: true } }), { said: {} }, NOW, ["must"])?.id).toBe("exam-now:أمن");
  });

  it("sums the day up when asked", () => {
    expect(brief({ ...calm, lecturesLeft: 2, sessionsToday: 1 })).toBe("باقي لك محاضرتين اليوم وجلسة وحدة للمذاكرة، وأقرب اختبار قواعد البيانات بعد 20 يوماً.");
    expect(brief({ ...calm, hasRecord: false, hasSchedule: false })).toContain("ارفع سجلك");
  });

  it("asks about the lecture that just ended, once, and can write the absence down", () => {
    const all = thoughts({ ...calm, ended: { code: "CS1", name: "الشبكات", day: "2026-11-15" } });
    expect(all[0]).toMatchObject({ text: "خلصت محاضرة الشبكات. حضرتها؟", no: "إيه حضرت", absent: { code: "CS1", day: "2026-11-15" } });
    expect(pick(all, { said: { [all[0].id]: NOW - 1000 } }, NOW)?.id).not.toBe(all[0].id);
  });

  it("unasked, never says what the page already says", () => {
    const busy: Partial<Situation> = { lecture: { name: "الشبكات", inMin: 20, room: null, roomHref: "" }, exam: { subject: "أمن", days: 4, studied: false }, absence: { name: "الشبكات", remaining: 0, over: false, today: true }, missed: 3 };
    const on = (path: string, more: Partial<Situation> = {}) => { const s = { ...calm, ...busy, ...more, path }; return unasked(thoughts(s), s).map((h) => h.id.split(":")[0]); };
    expect(on("/dashboard")).toEqual([]);
    expect(on("/time")).toEqual([]);
    expect(on("/gpa")).toEqual(["lecture", "absence", "exam-week", "missed"]);
    // the warning comes on the day it can still change something
    expect(on("/gpa", { absence: { name: "الشبكات", remaining: 0, over: false, today: false } })).not.toContain("absence");
    expect(on("/chat")).toEqual([]);
    // only the student knows this one: it is asked wherever they are
    expect(on("/dashboard", { ended: { code: "CS1", name: "الشبكات", day: "2026-11-15" } })).toEqual(["attended"]);
  });
});
