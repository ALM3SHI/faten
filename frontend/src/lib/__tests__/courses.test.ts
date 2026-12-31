import { describe, expect, it } from "vitest";
import { collectCourses, courseHref, courseKey, courseOfFile, creditsLabel, examsOf, findCourse, packsOf, tasksOf, termCourses } from "@/lib/courses";
import type { Exam } from "@/lib/exams";
import type { EnrichedCourse } from "@/lib/transcript-parser";
import type { PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";
import type { StudyPack } from "@/store/studyStore";

const slot = (course_code: string, course_name: string, day = "الأحد"): ScheduleSlot => ({ course_code, course_name, day, start_time: "08:00", end_time: "09:40", type: "نظري" });
const rec = (code: string, nameAr: string, more: Partial<EnrichedCourse> = {}) => ({ code, nameAr, name: nameAr, nameEn: "", creditHours: 0, grade: null, semester: "", ...more }) as EnrichedCourse;

const COURSES = collectCourses(
  [slot("CS 2352", "هياكل"), slot("CS 2352", "هياكل", "الثلاثاء"), slot("MATH1101", "رياضيات")],
  [rec("CS2352", "هياكل البيانات", { creditHours: 3 }), rec("ENG101", "لغة إنجليزية")],
  [rec("CS2352", "هياكل البيانات", { grade: "D", semester: "1446" }), rec("CS1101", "برمجة", { grade: "A", creditHours: 4, semester: "1445" })],
);
const ds = findCourse(COURSES, "cs-2352")!;

describe("one course from every source", () => {
  it("two spellings of a code are one course", () => {
    expect(courseKey(" cs 2352 ")).toBe("CS2352");
    expect(courseKey("CS-2352")).toBe("CS2352");
    expect(courseKey(null)).toBe("");
    expect(COURSES.map((c) => c.key)).toEqual(["CS2352", "MATH1101", "ENG101", "CS1101"]);
  });

  it("takes the lectures from the timetable and the name and hours from the record", () => {
    expect(ds).toMatchObject({ code: "CS 2352", name: "هياكل البيانات", credits: 3, current: true, grade: "D" });
    expect(ds.slots).toHaveLength(2);
    expect(findCourse(COURSES, "ENG101")).toMatchObject({ slots: [], credits: null, current: true });
    expect(findCourse(COURSES, "CS1101")).toMatchObject({ current: false, grade: "A", credits: 4 });
  });

  it("keeps the latest grade whichever order the terms come in", () => {
    const [c] = collectCourses([], [], [rec("X1", "س", { grade: "B", semester: "1447" }), rec("X1", "س", { grade: "F", semester: "1445" })]);
    expect(c.grade).toBe("B");
  });

  it("an unknown or empty code finds nothing", () => {
    expect(findCourse(COURSES, "CS9999")).toBeNull();
    expect(findCourse(COURSES, "")).toBeNull();
    expect(courseHref("CS 2352")).toBe("/course?code=CS2352");
  });
});

describe("what belongs to a course", () => {
  it("exams by code, or by name when added without a code", () => {
    const e = (id: string, course_code: string | null, subject: string) => ({ id, course_code, subject }) as Exam;
    const found = examsOf(ds, [e("1", "CS2352", "x"), e("2", null, "هياكل  البيانات"), e("3", "MATH1101", "هياكل البيانات"), e("4", null, "رياضيات")]);
    expect(found.map((x) => x.id)).toEqual(["1", "2"]);
  });

  it("study sessions apart from dated items", () => {
    const t = (title: string, courseCode: string, targetDate?: string) => ({ title, courseCode, targetDate }) as PlanTask;
    const { sessions, dated } = tasksOf(ds, [t("a", "CS2352"), t("b", "cs 2352", "2026-10-10"), t("c", "MATH1101")]);
    expect([sessions, dated].map((x) => x.map((y) => y.title))).toEqual([["a"], ["b"]]);
  });

  it("quick reviews linked to it, or made from one of its lectures", () => {
    const p = (id: string, more: Partial<StudyPack>) => ({ id, ...more }) as StudyPack;
    const packs = [p("1", { courseCode: "CS2352" }), p("2", { lectureId: "L1" }), p("3", { lectureId: "L1", courseCode: "MATH1101" }), p("4", {})];
    expect(packsOf(ds, packs, ["L1"]).map((x) => x.id)).toEqual(["1", "2"]);
  });
});

describe("the course a file name states", () => {
  it("by code or by name, and never a guess between two", () => {
    expect(courseOfFile("CS2352_ch3.pdf", COURSES)?.key).toBe("CS2352");
    expect(courseOfFile("cs 2352 lecture 4.pdf", COURSES)?.key).toBe("CS2352");
    expect(courseOfFile("محاضرة_هياكل_البيانات_3.pdf", COURSES)?.key).toBe("CS2352");
    expect(courseOfFile("Chapter 3.pdf", COURSES)).toBeNull();
    expect(courseOfFile("CS2352 MATH1101.pdf", COURSES)).toBeNull();
  });
});

describe("numbers", () => {
  it("hours in words", () => {
    expect([1, 2, 3].map(creditsLabel)).toEqual(["ساعة", "ساعتين", "3 ساعات"]);
  });
});

describe("termCourses", () => {
  const slot = (course_code: string, course_name: string) => ({ course_code, course_name, day: "الأحد", start_time: "08:00", end_time: "09:40", type: "نظري" });
  it("a timetable typed by hand is enough to plan a week, with no record", () => {
    expect(termCourses([slot("", "مقدمة في البرمجة"), slot("", "مقدمة في البرمجة")] as never, []).map((c) => [c.code, c.nameAr])).toEqual([["مقدمة في البرمجة", "مقدمة في البرمجة"]]);
  });
  it("one course in both is one course, as the record has it", () => {
    const [c, ...rest] = termCourses([slot("cs 2352", "شبكات")] as never, [{ code: "CS2352", name: "شبكات الحاسب", nameAr: "شبكات الحاسب", nameEn: "", creditHours: 4 }] as never);
    expect([c.nameAr, c.creditHours, rest.length]).toEqual(["شبكات الحاسب", 4, 0]);
  });
});
