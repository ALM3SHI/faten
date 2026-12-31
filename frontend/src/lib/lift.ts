/** Sessions that can raise a low GPA: this term's courses, in free time left this week. */
import { getCurrentTerm } from "@/lib/academic-term";
import type { AgendaInput } from "@/lib/agenda";
import { courseKey } from "@/lib/courses";
import { dayKey } from "@/lib/day";
import type { Due } from "@/lib/due";
import { placesFor, type Place } from "@/lib/gaps";
import type { EnrichedCourse } from "@/store/transcriptStore";

/** Below this the offer is made. */
export const LOW_GPA = 2.5;
const MINUTES = 45;
const AT_MOST = 3;

export interface LiftSession {
  course: { code: string; name: string };
  place: Place;
  minutes: number;
}

/** The nearest exam first, then the most hours. Once teaching has ended, only courses whose exam is still to come. */
export function liftSessions(courses: EnrichedCourse[], input: AgendaInput, now: Date, restDay?: number): LiftSession[] {
  const today = dayKey(now);
  const term = getCurrentTerm(now);
  if (!term || now < term.start) return [];
  const teaching = today <= dayKey(term.lastTeachingDay);
  const examOf = (code: string) =>
    input.exams.filter((e) => !e.done && e.date > today && courseKey(e.course_code ?? "") === courseKey(code)).map((e) => e.date).sort()[0];
  const chosen = courses
    .filter((c) => c.code)
    .map((c) => ({ code: c.code, name: c.nameAr || c.nameEn || c.code, hours: c.creditHours ?? 0, exam: examOf(c.code) }))
    .filter((c) => teaching || c.exam)
    // one already in the week does not need another
    .filter((c) => !input.tasks.some((t) => courseKey(t.courseCode) === courseKey(c.code) && (!t.targetDate || t.targetDate >= today)))
    .sort((a, b) => (a.exam ?? "9").localeCompare(b.exam ?? "9") || b.hours - a.hours)
    .slice(0, AT_MOST);
  const due = chosen.map((c): Due => ({
    key: `lift:${c.code}`,
    minutes: MINUTES,
    date: today,
    was: null,
    task: { title: c.name, courseCode: c.code, durationMinutes: MINUTES, suggestedDay: "", suggestedTime: "", priority: "high", reason: "" },
  }));
  const places = placesFor(due, now, input, restDay);
  return chosen.flatMap((c, i) => {
    const place = places[i];
    // a session after its exam helps nobody
    return place && (!c.exam || dayKey(place.date) < c.exam) ? [{ course: { code: c.code, name: c.name }, place, minutes: MINUTES }] : [];
  });
}
