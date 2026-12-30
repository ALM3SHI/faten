/**
 * A file the student gives فطن in the chat: read it, say what it holds, and
 * save it only after they agree.
 *
 * The transcript is read on this device (lib/transcript-parser.ts). The
 * timetable needs the server's vision reader, so a file is sent there only
 * when it looks like a timetable or the student says it is one.
 */

import { fetchWithAuth } from "@/lib/api";
import { count } from "@/lib/format-date";
import type { ParsedTranscript } from "@/lib/transcript-parser";
import { WEEK_DAYS, type ScheduleSlot } from "@/store/scheduleStore";

/** Same limit as the server (backend/services/schedule_vision.py). */
const MAX_BYTES = 10 * 1024 * 1024;
/** Longer than any transcript or timetable: a lecture or a book. */
const MAX_PAGES = 20;
/** A timetable is a page or two; anything longer is not worth asking about. */
const MAX_SCHEDULE_PAGES = 3;

export type UploadResult =
  | { kind: "record"; record: ParsedTranscript }
  | { kind: "schedule"; slots: ScheduleSlot[] }
  /** Short file we can't recognise: ask before sending it to the server. */
  | { kind: "unsure" }
  | { kind: "unknown" }
  | { kind: "error"; message: string };

/** A graded course or the hours footer: a timetable has neither. */
export function isRecord(r: ParsedTranscript): boolean {
  if (r.allCourses.length === 0) return false;
  return r.completedCourses.some((c) => c.grade) || r.attemptedHours != null;
}

const DAYS = ["الاحد", "الاثنين", "الثلاثاء", "الاربعاء", "الخميس"];
const DAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday"];

/** Two weekdays and a clock time. University PDFs may store Arabic reversed. */
export function looksLikeSchedule(text: string): boolean {
  const plain = text.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").toLowerCase();
  const has = (w: string) => plain.includes(w) || plain.includes([...w].reverse().join(""));
  const days = DAYS.filter(has).length + DAYS_EN.filter((d) => plain.includes(d)).length;
  return days >= 2 && /\d{1,2}:\d{2}/.test(plain);
}

const message = (e: unknown, fallback: string) =>
  // The PDF library reports in English; the student gets our own words.
  e instanceof Error && /[\u0600-\u06FF]/.test(e.message) ? e.message : fallback;

/** The timetable, read by the server. */
export async function readSchedule(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file);
  try {
    const data = await fetchWithAuth("/api/schedule/analyze-vision", { method: "POST", body: form });
    const slots: ScheduleSlot[] = Array.isArray(data?.schedule) ? data.schedule : [];
    return slots.length > 0 ? { kind: "schedule", slots } : { kind: "unknown" };
  } catch (e) {
    return { kind: "error", message: message(e, "ما قدرت أقرأ الجدول هالمرة. جرّب مرة ثانية بعد شوي.") };
  }
}

/** `onSchedule` fires when the file turns out to be a timetable, which takes longer to read. */
export async function readUpload(file: File, onSchedule?: () => void): Promise<UploadResult> {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return { kind: "error", message: "أقدر أقرأ ملفات PDF فقط. نزّل السجل أو الجدول من بوابة الجامعة بصيغة PDF وأرسله هنا." };
  }
  if (file.size > MAX_BYTES) return { kind: "error", message: "الملف أكبر من 10 ميجابايت. أرسل ملف السجل أو الجدول نفسه." };
  try {
    const { parseTranscriptPDF, readPdfText } = await import("@/lib/transcript-parser");
    const { text, pageCount } = await readPdfText(file, MAX_SCHEDULE_PAGES);
    if (pageCount > MAX_PAGES) return { kind: "unknown" };
    const record = await parseTranscriptPDF(file);
    if (isRecord(record)) return { kind: "record", record };
    if (looksLikeSchedule(text)) {
      onSchedule?.();
      return await readSchedule(file);
    }
    return { kind: pageCount <= MAX_SCHEDULE_PAGES ? "unsure" : "unknown" };
  } catch (e) {
    return { kind: "error", message: message(e, "ما قدرت أفتح الملف. تأكد إنه PDF سليم وبدون كلمة مرور.") };
  }
}

interface SavedRecord {
  name: string | null;
  nameEn: string | null;
  studentId: string | null;
  completedCourses: { code: string }[];
}

const compact = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, "").toLowerCase();

/** Names are compared only within one script and only when no number settles it. */
function differentName(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const [x, y] = [compact(a), compact(b)];
  return !x.startsWith(y) && !y.startsWith(x);
}

/** What the student should know before the new record replaces the saved one. */
export function recordWarning(record: ParsedTranscript, saved: SavedRecord, profileId: string): string | null {
  const savedId = (saved.studentId || profileId || "").replace(/\D/g, "");
  const newId = (record.studentId ?? "").replace(/\D/g, "");
  const someoneElse =
    savedId && newId
      ? savedId !== newId
      : differentName(record.name, saved.name) || (!(record.name && saved.name) && differentName(record.nameEn, saved.nameEn));
  if (someoneElse) return "انتبه: الاسم أو الرقم الجامعي في هذا السجل غير اللي في حسابك. لو ثبّته بيحل محل سجلك المحفوظ.";
  if (saved.completedCourses.length > record.completedCourses.length) {
    return `سجلك المحفوظ فيه مواد أكثر (${saved.completedCourses.length} مقابل ${record.completedCourses.length})، فممكن هذا ملف أقدم.`;
  }
  return null;
}

export function recordSavedText(record: ParsedTranscript): string {
  const parts = [
    record.gpa ? `معدلك ${record.gpa.toFixed(2)}` : null,
    count(record.completedCourses.length, "مادة مكتملة", "مواد مكتملة"),
    record.registeredCourses.length > 0 ? `${count(record.registeredCourses.length, "مادة", "مواد")} في هذا الفصل` : null,
  ].filter(Boolean);
  return `ثبّتت سجلك: ${parts.join("، ")}. من الحين يقرأ منه الموقع كله: «معدّلي» والملف الشخصي والخطة والمرشد، وما راح أطلبه منك مرة ثانية.`;
}

export function scheduleSavedText(slots: ScheduleSlot[]): string {
  return `ثبّتت جدولك: ${count(slots.length, "محاضرة", "محاضرات")} في الأسبوع. من الحين أعرف مواعيدك، و«وقتي» والغياب والخطة يقرون منه.`;
}

/** «الأحد: …» lines in week order, for the card the student checks. */
export function slotsByDay(slots: ScheduleSlot[]): { day: string; slots: ScheduleSlot[] }[] {
  return WEEK_DAYS.map((day) => ({
    day: day as string,
    slots: slots.filter((s) => s.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time)),
  })).filter((d) => d.slots.length > 0);
}

function wordsOf(text: string): string[] {
  return text
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[^\u0621-\u064Aa-zA-Z\s]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

const STUDY = new Set(["اشرح", "اشرحها", "اشرحه", "اشرحلي", "تشرحها", "تشرحه", "تشرح", "لخص", "لخصها", "لخصه", "لخصلي", "ذاكر", "ذاكرها", "درسني"]);
const LECTURE = new Set(["محاضره", "محاضرة"]);
const AROUND = new Set(["لي", "ياها", "اياها", "ياه", "الملف", "ملف", "المحاضره", "المحاضرة", "هذا", "هذي", "هذه", "هو", "هي", "ابغاك", "ابغى", "ابي", "ابيك", "ممكن", "في", "لو", "سمحت"]);

/** «اشرحها لي» under a file that is no record: about this file, not a question for فطن. */
export function asksToStudy(text: string): boolean {
  const words = wordsOf(text);
  // «لا، هذي محاضرة» answers «هو جدولك؟»; «لا تشرحها» asks for nothing
  const denied = words[0] === "لا";
  const rest = denied ? words.slice(1) : words;
  const asks = rest.some((w) => LECTURE.has(w) || (!denied && STUDY.has(w)));
  return asks && rest.every((w) => LECTURE.has(w) || (!denied && STUDY.has(w)) || AROUND.has(w) || YES.has(w));
}

const YES = new Set(["نعم", "ايه", "اي", "ايوه", "ايوا", "اجل", "اكيد", "تمام", "اوكي", "اوك", "طيب", "ثبته", "ثبت", "احفظه", "yes", "ok"]);
const NO = new Set(["لا", "لاا", "الغ", "الغه", "الغاء", "no"]);
const FILLER = new Set(["ثبته", "ثبت", "تثبته", "تحفظه", "السجل", "الجدول", "شكرا", "هذا", "جدولي", "سجلي", "هو", "خلاص", "خله"]);

/**
 * The student may type the answer instead of tapping it. Only a message that
 * is nothing but an answer counts; anything longer goes to فطن as a question.
 */
export function typedAnswer(text: string): "yes" | "no" | null {
  const words = wordsOf(text);
  if (words.length === 0) return null;
  if (NO.has(words[0])) return words.every((w) => NO.has(w) || FILLER.has(w)) ? "no" : null;
  return YES.has(words[0]) && words.every((w) => YES.has(w) || FILLER.has(w)) ? "yes" : null;
}
