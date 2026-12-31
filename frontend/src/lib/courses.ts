/**
 * One course, read from everywhere it is mentioned.
 *
 * The timetable, the record, exams, the study plan, absences and lectures
 * each keep their own course code, not always spelled the same («CS 2352»,
 * «CS2352»). `courseKey` gives them one spelling, and the functions here
 * collect what belongs to a course. Pure functions — lib/use-courses.ts
 * supplies the data.
 */

import type { Exam } from "@/lib/exams";
import type { EnrichedCourse } from "@/lib/transcript-parser";
import { extractYearKey } from "@/lib/transcript-utils";
import { isDatedEvent, type PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";
import type { StudyPack } from "@/store/studyStore";

/** One spelling per course: «cs 2352» and «CS-2352» are «CS2352» (backend: schemas/tutor.py). */
export function courseKey(code: string | null | undefined): string {
  return (code ?? "").toUpperCase().replace(/[\s\-_]/g, "").slice(0, 60);
}

export interface Course {
  key: string;
  /** As the timetable (or the record) spells it: absences are stored under this. */
  code: string;
  name: string;
  /** null when neither the record nor an earlier attempt says. */
  credits: number | null;
  slots: ScheduleSlot[];
  /** Studied this term (in the timetable or registered in the record). */
  current: boolean;
  /** The latest grade in the record, for a course taken before. */
  grade: string | null;
}

const termYear = (c: EnrichedCourse) => {
  const y = extractYearKey(c.semester || "");
  return Number.isFinite(y) ? y : 0;
};

/** This term's courses first, in timetable order, then the ones already taken. */
export function collectCourses(schedule: ScheduleSlot[], registered: EnrichedCourse[], completed: EnrichedCourse[]): Course[] {
  const map = new Map<string, Course>();
  const entry = (code: string, current: boolean): Course | null => {
    const key = courseKey(code);
    if (!key) return null;
    let c = map.get(key);
    if (!c) map.set(key, (c = { key, code: code.trim(), name: "", credits: null, slots: [], current, grade: null }));
    return c;
  };
  for (const s of schedule) {
    const c = entry(s.course_code || s.course_name || "", true);
    if (!c) continue;
    c.slots.push(s);
    c.name ||= s.course_name || "";
  }
  for (const r of registered) {
    const c = entry(r.code || "", true);
    if (!c) continue;
    // the record's name is the official one; the timetable's is often cut short
    c.name = r.nameAr || r.name || c.name;
    if (r.creditHours > 0) c.credits = r.creditHours;
  }
  for (const r of [...completed].sort((a, b) => termYear(a) - termYear(b))) {
    const c = entry(r.code || "", false);
    if (!c) continue;
    c.name ||= r.nameAr || r.name || r.nameEn || "";
    if (r.creditHours > 0) c.credits ??= r.creditHours;
    if (r.grade) c.grade = r.grade;
  }
  for (const c of map.values()) c.name ||= c.code;
  return [...map.values()].sort((a, b) => Number(b.current) - Number(a.current));
}

export function findCourse(courses: Course[], code: string | null | undefined): Course | null {
  const key = courseKey(code);
  return (key && courses.find((c) => c.key === key)) || null;
}

export function courseHref(code: string): string {
  return `/course?code=${encodeURIComponent(courseKey(code))}`;
}

const plain = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/\s+/g, " ").trim().toLowerCase();

/** Exams of a course: by code, or by name when the exam was added without one. */
export function examsOf(course: Course, exams: Exam[]): Exam[] {
  return exams.filter((e) => (e.course_code ? courseKey(e.course_code) === course.key : plain(e.subject) === plain(course.name)));
}

/** The course an exam is in, the other way round. */
export function courseOfExam(exam: Exam, courses: Course[]): Course | null {
  return courses.find((c) => examsOf(c, [exam]).length > 0) ?? null;
}

/** Weekly study sessions, and dated one-off items (a deadline, a quiz). */
export function tasksOf(course: Course, tasks: PlanTask[]): { sessions: PlanTask[]; dated: PlanTask[] } {
  const mine = tasks.filter((t) => courseKey(t.courseCode) === course.key);
  return { sessions: mine.filter((t) => !isDatedEvent(t)), dated: mine.filter(isDatedEvent) };
}

/** Quick reviews of a course: linked to it, or made from one of its lectures. */
export function packsOf(course: Course, packs: StudyPack[], lectureIds: string[]): StudyPack[] {
  return packs.filter((p) => (p.courseCode ? courseKey(p.courseCode) === course.key : !!p.lectureId && lectureIds.includes(p.lectureId)));
}

/** The course a file name states («CS2352_ch3.pdf»); null unless exactly one fits. */
export function courseOfFile(fileName: string, courses: Course[]): Course | null {
  const byCode = courseKey(fileName);
  const byName = plain(fileName.replace(/[_-]/g, " "));
  const hits = courses.filter((c) => (/\d/.test(c.key) && byCode.includes(c.key)) || (c.name.length > 5 && byName.includes(plain(c.name))));
  return hits.length === 1 ? hits[0] : null;
}

/** 1 → «ساعة» · 2 → «ساعتين» · 3 → «3 ساعات». */
export function creditsLabel(n: number): string {
  return n === 1 ? "ساعة" : n === 2 ? "ساعتين" : `${n} ساعات`;
}

export type TermCourse = Pick<EnrichedCourse, "code" | "name" | "nameAr" | "nameEn" | "creditHours"> & Partial<Pick<EnrichedCourse, "difficulty">>;

/** What the student studies this term, for a study plan: from the record, and from the timetable what the record does not have. */
export function termCourses(schedule: ScheduleSlot[], registered: EnrichedCourse[]): TermCourse[] {
  const out = new Map<string, TermCourse>(registered.map((c) => [courseKey(c.code), c]));
  for (const s of schedule) {
    const code = (s.course_code || s.course_name || "").trim();
    const key = courseKey(code);
    if (key && !out.has(key)) out.set(key, { code, name: s.course_name || code, nameAr: s.course_name || code, nameEn: "", creditHours: 3 });
  }
  return [...out.values()];
}
