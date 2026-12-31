import { describe, expect, it } from "vitest";
import { getCurrentTerm } from "@/lib/academic-term";
import { PAUSES, TERMS, pauseOn, teachesOn } from "@/lib/teaching-days";
import { UQU_CALENDAR } from "@/lib/uqu-calendar-data";
import { buildAgenda, nextUp, nextUpWhen } from "@/lib/agenda";
import { dayLine, lecturesLeftToday, lectureWhen, momentOf, nextLecture } from "@/lib/today";
import type { ScheduleSlot } from "@/store/scheduleStore";

const schedule = ["الأحد", "الخميس"].map((day) => ({ course_code: "CS1", course_name: "شبكات", day, start_time: "08:00", end_time: "09:40", type: "نظري" }) as ScheduleSlot);
const input = { schedule, tasks: [], completed: [], exams: [] };
/** Sunday in the autumn break; Thursday in final exams. */
const BREAK = new Date(2026, 10, 22, 7, 30);
const FINALS = new Date(2026, 11, 31, 7, 30);

it("the dates are the official calendar's", () => {
  const all = UQU_CALENDAR.flatMap((t) => t.events);
  const finals = all.filter((e) => e.title === "الاختبارات النهائية");
  expect(TERMS).toEqual(all.filter((e) => e.title.startsWith("بداية الفصل")).map((e, i) => [e.start, finals[i].start, finals[i].end]));
  expect(PAUSES).toEqual([...all.filter((e) => e.type === "holiday"), ...finals].map((e) => [e.title, e.start, e.end]));
});

describe("days without lectures", () => {
  it("a holiday, final exams and the time between terms hold none", () => {
    expect([new Date(2026, 10, 15), BREAK, FINALS, new Date(2027, 0, 12), new Date(2027, 0, 17)].map(teachesOn)).toEqual([true, false, false, false, true]);
    // a calendar that has run out hides nobody's timetable
    expect(teachesOn(new Date(2027, 8, 5))).toBe(true);
    expect(pauseOn(BREAK)).toMatchObject({ title: "إجازة الخريف", until: new Date(2026, 10, 28) });
    expect(pauseOn(FINALS)?.title).toBe("الاختبارات النهائية");
  });

  it("the day, the next lecture and the headline all agree", () => {
    for (const now of [BREAK, FINALS]) {
      expect(buildAgenda(now, input)).toEqual([]);
      expect(lecturesLeftToday(schedule, now)).toBe(0);
      expect(momentOf(now, input)).toMatchObject({ kind: "over", empty: true });
    }
    expect(dayLine([], 450, false, "إجازة الخريف")).toBe("إجازة الخريف، ما فيه محاضرات.");
    expect(lectureWhen(nextLecture(schedule, BREAK)!, BREAK)).toMatch(/^الأحد 29 نوفمبر، 8:00 ص$/);
    expect(nextUpWhen(nextUp(FINALS, input)!)).toMatch(/^الأحد 17 يناير، 8:00 ص$/);
  });

  it("final exams still belong to their term", () => {
    expect(getCurrentTerm(FINALS)?.term).toBe("الفصل الدراسي الأول");
  });
});

describe("an exam today", () => {
  const exam = { id: "e", subject: "قواعد", course_code: "CS2", exam_type: "midterm", date: "2026-11-15", time: "10:00", duration_minutes: 120, location: null, notes: "", done: false } as never;
  const day = { ...input, schedule: [{ ...schedule[0], start_time: "09:00", end_time: "10:40" }], exams: [exam] };
  it("leads the day when it is near, and names the lecture it falls on", () => {
    const m = momentOf(new Date(2026, 10, 15, 8, 30), day);
    expect(m).toMatchObject({ kind: "next", item: { kind: "exam" }, inMin: 90, clash: { kind: "lecture" } });
    expect(momentOf(new Date(2026, 10, 15, 9, 30), day)).toMatchObject({ kind: "next", item: { kind: "exam" } });
    expect(momentOf(new Date(2026, 10, 15, 10, 5), day)).toMatchObject({ kind: "now", item: { kind: "exam" } });
  });
});
