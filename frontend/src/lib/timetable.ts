/**
 * A timetable before it is saved: what the student typed, or what was read
 * from a photo or a PDF, checked the same way. Pure functions; the page
 * (app/schedule) and its editor (components/schedule) use them.
 */

import { toMinutes } from "@/lib/prayer-times";
import { WEEK_DAYS, type ScheduleSlot } from "@/store/scheduleStore";

/** Same limit as the server (backend/services/schedule_vision.py). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const PHOTO = ["image/jpeg", "image/png", "image/webp"];
export const ACCEPT = ["application/pdf", ".pdf", ...PHOTO].join(",");

export const isPhoto = (file: Pick<File, "type">) => PHOTO.includes(file.type);
const isPdf = (file: Pick<File, "type" | "name">) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Why this file cannot be sent, or null. A photo is made smaller first, so only a PDF can be too big. */
export function uploadProblem(file: Pick<File, "type" | "name" | "size">): string | null {
  if (file.size === 0) return "الملف فاضي. جرّب ملف ثاني.";
  if (isPhoto(file)) return null;
  if (!isPdf(file)) return "نقرأ PDF أو صورة (JPG أو PNG أو WebP). خذ لقطة شاشة لجدولك وارفعها.";
  return file.size > MAX_UPLOAD_BYTES ? "الملف أكبر من 10 ميجابايت. ارفع صفحة الجدول وحدها، أو لقطة شاشة لها." : null;
}

export interface LectureInput {
  course: string;
  days: string[];
  start: string;
  end: string;
  lab: boolean;
  building: string;
  room: string;
}

export const EMPTY_LECTURE: LectureInput = { course: "", days: [], start: "", end: "", lab: false, building: "", room: "" };

/** What is missing, in the order it is asked for; null when it can be added. */
export function lectureProblem(f: LectureInput): { field: "course" | "days" | "start" | "end"; text: string } | null {
  if (!f.course.trim()) return { field: "course", text: "اكتب اسم المادة." };
  if (f.days.length === 0) return { field: "days", text: "اختر يومها." };
  if (!f.start) return { field: "start", text: "متى تبدأ؟" };
  if (!f.end) return { field: "end", text: "متى تخلص؟" };
  if (toMinutes(f.end) <= toMinutes(f.start)) return { field: "end", text: "وقت النهاية لازم يكون بعد البداية." };
  return null;
}

/** Lectures here last 50 minutes: the end is filled in for the student, who can change it. */
export function defaultEnd(start: string): string {
  if (!/^\d{2}:\d{2}$/.test(start)) return "";
  const m = Math.min(toMinutes(start) + 50, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * One lecture on several days is several slots. A typed name that is one of
 * the known courses takes its code; any other name is its own code, because
 * absences, exams and colours are all kept by code.
 */
export function slotsOf(f: LectureInput, known: { code: string; name: string }[]): ScheduleSlot[] {
  const hit = known.find((c) => same(c.name, f.course) || same(c.code, f.course));
  const name = f.course.replace(/\s+/g, " ").trim();
  return f.days.map((day) => ({
    course_code: hit?.code ?? codeFrom(name),
    course_name: hit?.name ?? name,
    day,
    start_time: f.start,
    end_time: f.end,
    type: f.lab ? "عملي" : "نظري",
    ...(f.room.trim() && { room: f.room.trim() }),
    ...(f.building.trim() && { building: f.building.trim() }),
  }));
}

/** A slash would split the address the course's absences are kept at. */
const codeFrom = (name: string) => name.replace(/\//g, "-").slice(0, 60);

export function inputOf(s: ScheduleSlot): LectureInput {
  return { course: s.course_name || s.course_code, days: [s.day], start: s.start_time, end: s.end_time, lab: s.type === "عملي", building: s.building ?? "", room: s.room ?? "" };
}

/** What the reader could not make out; the timetable is not saved with one of these in it. */
export function slotProblem(s: ScheduleSlot): string | null {
  return lectureProblem(inputOf(s))?.text ?? (WEEK_DAYS.some((d) => d === s.day) ? null : "اختر يومها.");
}

/** The other lecture at the same time, by index. Not an error: a university can do that to a student. */
export function clashOf(slots: ScheduleSlot[], index: number): ScheduleSlot | null {
  const a = slots[index];
  if (slotProblem(a)) return null;
  return slots.find((b, i) => i !== index && b.day === a.day && !slotProblem(b) && toMinutes(b.start_time) < toMinutes(a.end_time) && toMinutes(a.start_time) < toMinutes(b.end_time)) ?? null;
}

/** As it is kept: in the week's order, each lecture once, each with a code. */
export function readyToSave(slots: ScheduleSlot[]): ScheduleSlot[] {
  const at = (s: ScheduleSlot) => WEEK_DAYS.findIndex((d) => d === s.day) * 1440 + toMinutes(s.start_time);
  const seen = new Set<string>();
  return slots
    .map((s) => ({ ...s, course_code: s.course_code.trim() || codeFrom(s.course_name.trim()) }))
    .filter((s) => {
      const key = [s.course_code, s.day, s.start_time, s.end_time, s.type].join("|");
      return !seen.has(key) && Boolean(seen.add(key));
    })
    .sort((a, b) => at(a) - at(b));
}

/** A phone's photo is several megabytes of what a timetable needs one of. */
const LONG_SIDE = 2400;
export async function smallerPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    if (k === 1 && file.size <= 2 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    return blob ? new File([blob], "timetable.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // the server says what is wrong with it
  }
}
