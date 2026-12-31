import { roomOnMap } from "@/lib/rooms";
import { parseTimeToMinutes } from "@/lib/schedule-grid";
import { getCurrentTerm, weekdayIndex } from "@/lib/academic-term";
import { teachesOn } from "@/lib/teaching-days";
import { absenceStatus, coursesFromSchedule, estimateSessions } from "@/lib/attendance";
import type { Situation } from "@/lib/companion";
import { dayKey, daysBetween, upcomingExams } from "@/lib/exams";
import { courseKey } from "@/lib/courses";
import { normalizePath } from "@/lib/routes";
import { missedSessions } from "@/lib/due";
import { lecturesLeftToday, nextLecture } from "@/lib/today";
import { isDatedEvent, isTaskDone, usePlanStore, weekOf } from "@/store/planStore";
import { useAttendanceStore } from "@/store/attendanceStore";
import { useExamsStore } from "@/store/examsStore";
import { usePomodoroStore } from "@/store/pomodoroStore";
import { useProfileStore } from "@/store/profileStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { useStudyStore } from "@/store/studyStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { useWorkspaceMissing } from "@/lib/workspace-missing";

/** What the account says at this moment, read when he needs it. */
export function situation(pathname: string, ready: boolean, now = new Date()): Situation {
  const record = useTranscriptStore.getState();
  const { schedule } = useScheduleStore.getState();
  const { plan, completed } = usePlanStore.getState();
  const { goals } = useProfileStore.getState();
  const attendance = useAttendanceStore.getState();
  const packs = useStudyStore.getState().packs;
  const today = dayKey(now);
  const minute = now.getHours() * 60 + now.getMinutes();

  const next = nextLecture(schedule, now);
  const lecture = next && next.dayOffset === 0 ? { name: next.slot.course_name || next.slot.course_code, inMin: next.startMin - minute, room: next.slot.room || null, roomHref: roomOnMap(next.slot.room, next.slot.building) ?? "" } : null;

  // the last lecture that is over, asked about while it is still fresh
  const over = (teachesOn(now) ? schedule : [])
    .filter((s) => weekdayIndex(String(s.day ?? "")) === now.getDay())
    .map((s) => ({ s, end: parseTimeToMinutes(s.end_time ?? "") ?? -1 }))
    .filter(({ s, end }) => end >= 0 && end <= minute && minute - end <= 180 && !attendance.courses[s.course_code]?.entries.some((e) => e.date === today))
    .sort((a, b) => b.end - a.end)[0];
  const ended = over ? { code: over.s.course_code, name: over.s.course_name || over.s.course_code, day: today } : null;

  const coming = upcomingExams(useExamsStore.getState().exams, today);
  const first = coming[0];
  const code = first ? courseKey(first.course_code) : "";
  const studied = Boolean(first) && packs.some((p) => (code && courseKey(p.courseCode) === code) || p.title.includes(first.subject));

  const term = getCurrentTerm(now);
  let absence: Situation["absence"] = null;
  for (const c of coursesFromSchedule(schedule)) {
    const saved = attendance.courses[c.code];
    if (!saved?.entries.length) continue;
    const st = absenceStatus(saved.entries, saved.totalOverride ?? estimateSessions(c, term));
    if (st.total > 0 && (!absence || st.remaining < absence.remaining)) absence = { name: c.name, remaining: st.remaining, over: st.level === "deprived", today: teachesOn(now) && c.weekdays.includes(now.getDay()) };
  }

  const week = weekOf(now);
  const open = (plan?.tasks ?? []).filter((t) => !isDatedEvent(t) && !isTaskDone(completed, t, week));
  const dow = now.getDay();

  return {
    path: normalizePath(pathname),
    ready: ready && !useWorkspaceMissing.getState().missing,
    hour: now.getHours(),
    hasRecord: record.completedCourses.length > 0 || record.currentCourses.length > 0,
    hasSchedule: schedule.length > 0,
    lecture,
    lecturesLeft: lecturesLeftToday(schedule, now),
    ended,
    exam: first ? { subject: first.subject, days: daysBetween(today, first.date), studied } : null,
    exams: coming.length,
    absence,
    missed: missedSessions(now, { schedule, tasks: plan?.tasks ?? [], completed, exams: useExamsStore.getState().exams }).filter((d) => d.date !== today).length,
    sessionsToday: open.filter((t) => weekdayIndex(t.suggestedDay) === dow).length,
    hasPlan: Boolean(plan?.tasks.length),
    focusing: usePomodoroStore.getState().timerState === "running",
    gpa: record.gpa ?? 0,
    target: goals.targetGpa,
    here: new Set([...document.querySelectorAll<HTMLElement>("[data-fennec]")].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.fennec!)),
  };
}

/** Absences a course still allows; null when it is not in the timetable. */
export function remainingFor(code: string, now = new Date()): number | null {
  const course = coursesFromSchedule(useScheduleStore.getState().schedule).find((c) => c.code === code);
  if (!course) return null;
  const saved = useAttendanceStore.getState().courses[code];
  return absenceStatus(saved?.entries ?? [], saved?.totalOverride ?? estimateSessions(course, getCurrentTerm(now))).remaining;
}
