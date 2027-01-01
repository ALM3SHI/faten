"use client";

import { useState } from "react";
import { Button } from "@/components/ds/button";
import { placeLabel } from "@/components/time/later";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import type { AgendaInput } from "@/lib/agenda";
import { dayKey } from "@/lib/day";
import { lengthInWords } from "@/lib/due";
import { liftSessions } from "@/lib/lift";
import { toast } from "@/lib/toast";
import { usePlanStore } from "@/store/planStore";
import type { EnrichedCourse } from "@/store/transcriptStore";

/** When it was last answered, on this device: it is not brought up again for a week. */
const ANSWERED = "uqu_lift_answered";
const answeredLately = () => {
  try {
    return Date.now() - Number(window.localStorage.getItem(ANSWERED) ?? 0) < 7 * 86_400_000;
  } catch {
    return false;
  }
};

const answerNow = () => {
  try {
    window.localStorage.setItem(ANSWERED, String(Date.now()));
  } catch {
    /* it may be offered again */
  }
};

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * A GPA that needs a lift, and sessions for this term's courses: a finished one
 * cannot raise it. An offer: nothing goes into the week until the student takes
 * it, and what they take is for these days only.
 */
export function StudyOffer({ gpa, courses, input, now, restDay }: { gpa: number; courses: EnrichedCourse[]; input: AgendaInput; now: Date; restDay?: number }) {
  const addTask = usePlanStore((s) => s.addTask);
  const [closed, setClosed] = useState(answeredLately);
  const sessions = closed ? [] : liftSessions(courses, input, now, restDay);
  if (!sessions.length) return null;

  const answer = (take: boolean) => {
    if (take) {
      for (const { course, place, minutes } of sessions)
        addTask({
          title: `مذاكرة ${course.name}`,
          courseCode: course.code,
          courseName: course.name,
          durationMinutes: minutes,
          suggestedDay: AR_WEEKDAYS[place.date.getDay()],
          suggestedTime: clock(place.start),
          priority: "high",
          reason: "من مواد هالفصل، وهي اللي ترفع معدلك",
          targetDate: dayKey(place.date),
          taskType: "study",
        });
      toast.success("أضفتها لأسبوعك. تلقاها في «وقتي».");
    }
    answerNow();
    setClosed(true);
  };

  return (
    <section aria-labelledby="offer-title" className="rounded-card border border-info-line bg-info-soft p-4 sm:px-5">
      <h2 id="offer-title" className="font-bold">
        معدلك <span className="nums">{gpa.toFixed(2)}</span>، وأقرب شي يرفعه مواد هالفصل. أضيف لك جلسات؟
      </h2>
      <ul className="mt-2 space-y-1 text-small">
        {sessions.map(({ course, place, minutes }) => (
          <li key={course.code}>
            <b>{course.name}</b>
            <span className="nums text-ink-muted">، {placeLabel(place, now)}، {lengthInWords(minutes)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" size="sm" onClick={() => answer(true)}>أضفها لأسبوعي</Button>
        <Button variant="quiet" size="sm" onClick={() => answer(false)}>مو هالأسبوع</Button>
      </div>
    </section>
  );
}
