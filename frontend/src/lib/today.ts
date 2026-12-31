/**
 * "اليوم" on the dashboard: the next lecture from the saved timetable and
 * where the student is in the term. Pure functions — the card supplies `now`.
 */

import { AR_WEEKDAYS, getCurrentTerm, weekdayIndex } from "@/lib/academic-term";
import { parseTimeToMinutes } from "@/lib/schedule-grid";
import type { ScheduleSlot } from "@/store/scheduleStore";
import { formatClock, formatMinutes, type AgendaItem } from "@/lib/agenda";
import type { AbsenceStatus } from "@/lib/attendance";
import { count } from "@/lib/format-date";

export interface NextLecture {
  slot: ScheduleSlot;
  /** 0 = today, 1 = tomorrow, … */
  dayOffset: number;
  startMin: number;
  endMin: number;
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** The lecture in progress or the next one, looking up to a week ahead. */
export function nextLecture(schedule: ScheduleSlot[], now: Date): NextLecture | null {
  const nowMin = minutesOf(now);
  for (let offset = 0; offset < 7; offset++) {
    const dow = (now.getDay() + offset) % 7;
    const slots = schedule
      .filter((s) => weekdayIndex(String(s.day ?? "")) === dow)
      .map((slot) => {
        const startMin = parseTimeToMinutes(slot.start_time ?? "");
        const endMin = parseTimeToMinutes(slot.end_time ?? "");
        return startMin === null ? null : { slot, startMin, endMin: endMin ?? startMin + 50 };
      })
      .filter((x): x is { slot: ScheduleSlot; startMin: number; endMin: number } => x !== null)
      .sort((a, b) => a.startMin - b.startMin);
    const pick = offset === 0 ? slots.find((x) => x.endMin > nowMin) : slots[0];
    if (pick) return { ...pick, dayOffset: offset };
  }
  return null;
}

/** Lectures left today, counting the one in progress. */
export function lecturesLeftToday(schedule: ScheduleSlot[], now: Date): number {
  const nowMin = minutesOf(now);
  return schedule.filter((s) => {
    if (weekdayIndex(String(s.day ?? "")) !== now.getDay()) return false;
    const end = parseTimeToMinutes(s.end_time ?? "") ?? parseTimeToMinutes(s.start_time ?? "");
    return end !== null && end > nowMin;
  }).length;
}

/** "الآن" · "بعد 25 د" · "بعد ساعة" · "10:00 ص" · "بكرة 8:00 ص" · "الأحد 8:00 ص". */
export function lectureWhen(next: NextLecture, now: Date): string {
  const time = formatClock(next.slot.start_time);
  if (next.dayOffset === 0) {
    const nowMin = minutesOf(now);
    if (next.startMin <= nowMin) return "الآن";
    const diff = next.startMin - nowMin;
    if (diff < 60) return `بعد ${diff} د`;
    if (diff < 120) return "بعد ساعة";
    return time;
  }
  if (next.dayOffset === 1) return `بكرة ${time}`;
  return `${AR_WEEKDAYS[(now.getDay() + next.dayOffset) % 7]} ${time}`;
}

/** Week number of the current term (1-based), or null outside teaching weeks. */
export function termWeek(now: Date): { term: string; week: number } | null {
  const term = getCurrentTerm(now);
  if (!term) return null;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (day < term.start || day > term.lastTeachingDay) return null;
  const week = Math.floor((day.getTime() - term.start.getTime()) / (7 * 86_400_000)) + 1;
  return { term: term.term, week };
}

const some = (n: number, one: string, many: string, two: string) => (n === 1 ? one : count(n, one, many, two));

/** The day in one sentence, from what is really in it: what is left, and when it ends. */
export function dayLine(items: AgendaItem[], nowMin: number, dayOff = false): string {
  const all = items.filter((i) => i.kind !== "prayer");
  if (!all.length) return dayOff ? "يوم راحتك، ما فيه شي مجدول." : "يومك فاضي من المحاضرات والجلسات.";
  const undone = all.filter((i) => i.kind === "task" && !i.done && !i.task.targetDate).length;
  const left = all.filter((i) => Math.max(i.end, i.start + 1) > nowMin && !(i.kind === "task" && i.done));
  if (!left.length) return undone ? `خلص يومك، وباقي ${some(undone, "جلسة ما سويتها", "جلسات ما سويتها", "جلستين ما سويتهم")}.` : "خلصت يومك كامل. ارتاح.";
  const lectures = left.filter((i) => i.kind === "lecture").length;
  const sessions = left.filter((i) => i.kind === "task" && !i.task.targetDate).length;
  const exams = left.filter((i) => i.kind === "exam").length;
  const dates = left.length - lectures - sessions - exams;
  const parts = [
    exams ? some(exams, "اختبار", "اختبارات", "اختبارين") : "",
    lectures ? some(lectures, "محاضرة", "محاضرات", "محاضرتين") : "",
    sessions ? some(sessions, "جلسة مذاكرة", "جلسات مذاكرة", "جلستين مذاكرة") : "",
    dates ? some(dates, "موعد", "مواعيد", "موعدين") : "",
  ].filter(Boolean);
  const begun = left.length < all.length || left.some((i) => i.start <= nowMin);
  return `${begun ? "باقي لك" : "عندك اليوم"} ${parts.join(" و")}، وتخلص ${formatMinutes(Math.max(...left.map((i) => i.end)))}.`;
}

/** What missing one more would cost, said only when it is close. */
export function absenceNote(st: Pick<AbsenceStatus, "level" | "remaining" | "total">): string | null {
  if (st.total <= 0) return null;
  if (st.level === "deprived") return "تعدّيت حد الغياب";
  if (st.remaining === 0) return "لا تغيب، ما بقى لك ولا غياب";
  if (st.remaining === 1) return "باقي لك غياب واحد بس";
  return null;
}
