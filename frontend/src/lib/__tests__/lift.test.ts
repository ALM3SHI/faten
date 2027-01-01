import { describe, expect, it } from "vitest";
import type { AgendaInput } from "@/lib/agenda";
import { liftSessions } from "@/lib/lift";
import { nextLecture } from "@/lib/today";
import { dayKey } from "@/lib/day";
import type { Exam } from "@/lib/exams";
import type { EnrichedCourse } from "@/store/transcriptStore";

const course = (code: string, creditHours = 3) => ({ code, nameAr: `مادة ${code}`, creditHours }) as EnrichedCourse;
const exam = (course_code: string, date: string) => ({ id: course_code, subject: course_code, course_code, date, time: "08:00", done: false }) as Exam;
const input = (over: Partial<AgendaInput> = {}): AgendaInput => ({ schedule: [], tasks: [], exams: [], completed: [], ...over }) as AgendaInput;

describe("sessions offered to lift a GPA", () => {
  const thursday = new Date(2026, 9, 22, 18, 0);

  it("only days still to come this week, so none is missed the moment it is taken", () => {
    const got = liftSessions([course("CS1"), course("CS2"), course("CS3"), course("CS4")], input(), thursday);
    expect(got.length).toBeGreaterThan(0);
    expect(got.length).toBeLessThanOrEqual(3);
    for (const s of got) expect(dayKey(s.place.date) >= "2026-10-22" && dayKey(s.place.date) <= "2026-10-24").toBe(true);
  });

  it("the nearest exam first, and nothing after it", () => {
    const got = liftSessions([course("CS1", 4), course("CS2", 2)], input({ exams: [exam("CS2", "2026-10-24")] }), thursday);
    expect(got[0].course.code).toBe("CS2");
    expect(dayKey(got[0].place.date) < "2026-10-24").toBe(true);
  });

  it("in the finals only courses whose exam is still to come", () => {
    const finals = new Date(2026, 11, 31, 9, 0);
    expect(liftSessions([course("CS1")], input(), finals)).toEqual([]);
    expect(liftSessions([course("CS1"), course("CS2")], input({ exams: [exam("CS2", "2027-01-04")] }), finals).map((s) => s.course.code)).toEqual(["CS2"]);
  });
});

it("in the finals no lecture is announced from the next term", () => {
  const slots = [{ day: "الأحد", start_time: "10:00", end_time: "11:50", course_code: "CS1" }] as Parameters<typeof nextLecture>[0];
  expect(nextLecture(slots, new Date(2026, 11, 31, 9, 0))).toBeNull();
  expect(nextLecture(slots, new Date(2026, 9, 22, 9, 0))?.dayOffset).toBe(3);
});
