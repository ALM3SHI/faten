import { describe, expect, it } from "vitest";
import { EMPTY_LECTURE, MAX_UPLOAD_BYTES, clashOf, defaultEnd, lectureProblem, readyToSave, slotProblem, slotsOf, uploadProblem, type LectureInput } from "@/lib/timetable";
import type { ScheduleSlot } from "@/store/scheduleStore";

const typed = (o: Partial<LectureInput> = {}): LectureInput => ({ ...EMPTY_LECTURE, course: "مقدمة في البرمجة", days: ["الأحد"], start: "08:00", end: "08:50", ...o });
const slot = (o: Partial<ScheduleSlot> = {}): ScheduleSlot => ({ course_code: "CS1", course_name: "مقدمة", day: "الأحد", start_time: "08:00", end_time: "08:50", type: "نظري", ...o });

describe("a typed timetable", () => {
  it("asks for what is missing, one thing at a time", () => {
    expect(lectureProblem(EMPTY_LECTURE)?.field).toBe("course");
    expect(lectureProblem(typed({ days: [] }))?.field).toBe("days");
    expect(lectureProblem(typed({ end: "" }))?.field).toBe("end");
    expect(lectureProblem(typed({ end: "08:00" }))?.field).toBe("end");
    expect(lectureProblem(typed())).toBeNull();
  });

  it("puts one lecture on each of its days, and needs no course code", () => {
    const out = slotsOf(typed({ days: ["الأحد", "الثلاثاء"], room: " 12 ", lab: true }), []);
    expect(out.map((s) => s.day)).toEqual(["الأحد", "الثلاثاء"]);
    expect(out[0]).toMatchObject({ course_code: "مقدمة في البرمجة", course_name: "مقدمة في البرمجة", room: "12", type: "عملي" });
    expect(out[0]).not.toHaveProperty("building");
    expect(slotsOf(typed({ course: "رسم / تصميم" }), [])[0].course_code).not.toContain("/");
  });

  it("knows a course of the record by its name or its code", () => {
    const known = [{ code: "CS3302", name: "قواعد البيانات" }];
    for (const course of ["قواعد  البيانات", "cs3302"]) expect(slotsOf(typed({ course }), known)[0]).toMatchObject({ course_code: "CS3302", course_name: "قواعد البيانات" });
  });

  it("offers fifty minutes, never past midnight", () => {
    expect(defaultEnd("08:00")).toBe("08:50");
    expect(defaultEnd("23:30")).toBe("23:59");
    expect(defaultEnd("")).toBe("");
  });
});

describe("a timetable that was read", () => {
  it("does not pass a lecture whose end or day was not made out", () => {
    expect(slotProblem(slot())).toBeNull();
    expect(slotProblem(slot({ end_time: "" }))).toBeTruthy();
    expect(slotProblem(slot({ day: "السبت" }))).toBeTruthy();
  });

  it("points at two lectures at once, not at two that touch", () => {
    const week = [slot(), slot({ course_code: "CS2", start_time: "08:30", end_time: "09:20" }), slot({ course_code: "CS3", start_time: "09:20", end_time: "10:00" })];
    expect(clashOf(week, 0)?.course_code).toBe("CS2");
    expect(clashOf(week, 2)).toBeNull();
  });

  it("is saved in the week's order, once each, always with a code", () => {
    const out = readyToSave([slot({ day: "الخميس" }), slot(), slot(), slot({ course_code: "", course_name: "نحو", start_time: "07:00" })]);
    expect(out.map((s) => `${s.course_code} ${s.day}`)).toEqual(["نحو الأحد", "CS1 الأحد", "CS1 الخميس"]);
  });
});

it("takes a PDF or a photo, and says what to send instead of anything else", () => {
  expect(uploadProblem({ name: "t.PDF", type: "", size: 10 })).toBeNull();
  expect(uploadProblem({ name: "t.jpg", type: "image/jpeg", size: MAX_UPLOAD_BYTES * 2 })).toBeNull();
  expect(uploadProblem({ name: "t.pdf", type: "application/pdf", size: MAX_UPLOAD_BYTES + 1 })).toContain("10");
  expect(uploadProblem({ name: "t.heic", type: "image/heic", size: 10 })).toContain("JPG");
  expect(uploadProblem({ name: "t.pdf", type: "application/pdf", size: 0 })).toBeTruthy();
});
