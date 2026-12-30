import { describe, expect, it } from "vitest";
import { asksToStudy, isRecord, looksLikeSchedule, recordWarning, slotsByDay, typedAnswer } from "@/lib/chat-upload";
import type { ParsedTranscript } from "@/lib/transcript-parser";

const course = (code: string, grade: string | null = "A") => ({ code, grade }) as ParsedTranscript["allCourses"][number];
const record = (patch: Partial<ParsedTranscript> = {}) => {
  const completedCourses = patch.completedCourses ?? [course("CS1101")];
  return { name: "عمر علي", nameEn: "OMAR ALI", studentId: "441000000", attemptedHours: null, registeredCourses: [], ...patch, completedCourses, allCourses: patch.allCourses ?? completedCourses } as ParsedTranscript;
};
const saved = { name: "عمر علي", nameEn: "Omar Ali", studentId: "441000000", completedCourses: [{ code: "CS1101" }] };

describe("typedAnswer", () => {
  it.each(["ايه", "إيه", "نعم!", "أيوه ثبّته", "ثبته", "تمام", "اوكي", "ايه هذا جدولي"])("«%s» is yes", (t) => expect(typedAnswer(t)).toBe("yes"));
  it.each(["لا", "لا شكراً", "لا تثبته", "الغ"])("«%s» is no", (t) => expect(typedAnswer(t)).toBe("no"));
  it.each(["كم معدلي؟", "لا أدري كم معدلي", "ايه بس كم باقي لي غياب؟", "", "؟", "السجل"])("«%s» is not an answer", (t) => expect(typedAnswer(t)).toBeNull());
});

describe("asksToStudy", () => {
  it.each(["اشرحها لي", "نعم اشرح لي الملف", "ايه لخصها", "ذاكرها", "لا، هذي محاضرة", "هذي محاضرة"])("«%s» is about the file", (t) => expect(asksToStudy(t)).toBe(true));
  it.each(["نعم", "لا", "لا تشرحها", "اشرح لي الفرق بين المكدس والطابور", "كم معدلي؟", ""])("«%s» is not", (t) => expect(asksToStudy(t)).toBe(false));
});

describe("what kind of file it is", () => {
  it("needs grades or the hours footer to be a transcript", () => {
    expect(isRecord(record())).toBe(true);
    expect(isRecord(record({ completedCourses: [], allCourses: [course("CS1101", null)], attemptedHours: 15 }))).toBe(true);
    expect(isRecord(record({ completedCourses: [], allCourses: [course("CS1101", null)] }))).toBe(false);
    expect(isRecord(record({ completedCourses: [] }))).toBe(false);
  });

  it("knows a timetable by its days and times, even with reversed Arabic", () => {
    expect(looksLikeSchedule("الأحد الإثنين 08:00 - 09:40")).toBe(true);
    expect(looksLikeSchedule(`${[..."الاحد"].reverse().join("")} ${[..."الثلاثاء"].reverse().join("")} 8:00`)).toBe(true);
    expect(looksLikeSchedule("Sunday Monday 10:00")).toBe(true);
    expect(looksLikeSchedule("الأحد الإثنين")).toBe(false);
    expect(looksLikeSchedule("المحاضرة الأولى 10:00")).toBe(false);
  });
});

describe("recordWarning", () => {
  it("is quiet for the student's own newer record, and for a first record", () => {
    expect(recordWarning(record(), saved, "")).toBeNull();
    expect(recordWarning(record(), { name: null, nameEn: null, studentId: null, completedCourses: [] }, "")).toBeNull();
  });
  it("trusts the student number over the spelling of the name", () => {
    expect(recordWarning(record({ name: "عمر" }), saved, "")).toBeNull();
    expect(recordWarning(record({ studentId: "442999999" }), saved, "")).toMatch(/انتبه/);
    expect(recordWarning(record({ studentId: "442999999" }), { ...saved, studentId: null }, "441000000")).toMatch(/انتبه/);
  });
  it("falls back to the name when a number is missing", () => {
    expect(recordWarning(record({ studentId: null, name: "سعد فهد" }), saved, "")).toMatch(/انتبه/);
    expect(recordWarning(record({ studentId: null, name: null }), saved, "")).toBeNull();
  });
  it("mentions an older file", () => {
    expect(recordWarning(record(), { ...saved, completedCourses: [{ code: "A" }, { code: "B" }] }, "")).toMatch(/2 مقابل 1/);
  });
});

it("lists the timetable in week and clock order", () => {
  const s = (day: string, start_time: string) => ({ course_code: "X", course_name: "", day, start_time, end_time: "", type: "نظري" });
  expect(slotsByDay([s("الخميس", "08:00"), s("الأحد", "13:00"), s("الأحد", "08:00")]).map((d) => [d.day, d.slots.map((x) => x.start_time)])).toEqual([
    ["الأحد", ["08:00", "13:00"]],
    ["الخميس", ["08:00"]],
  ]);
});
