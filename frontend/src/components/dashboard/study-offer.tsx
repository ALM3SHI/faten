"use client";

import { useState } from "react";
import { Button } from "@/components/ds/button";
import type { AgenticAction } from "@/components/dashboard/analytics";
import { formatClock } from "@/lib/agenda";
import { lengthInWords } from "@/lib/due";
import { toast } from "@/lib/toast";
import { usePlanStore } from "@/store/planStore";

const keyOf = (a: AgenticAction) => `uqu_intervention_applied_${a.intervention_id}`;
const answered = (a: AgenticAction) => {
  try {
    return window.localStorage.getItem(keyOf(a)) !== null;
  } catch {
    return false;
  }
};

/**
 * A GPA that needs a lift, and sessions for the courses that pulled it down.
 * An offer: nothing goes into the week until the student takes it.
 */
export function StudyOffer({ action }: { action: AgenticAction }) {
  const addTask = usePlanStore((s) => s.addTask);
  const mine = usePlanStore((s) => s.plan?.tasks);
  const [closed, setClosed] = useState(() => answered(action));
  const sessions = action.scheduled_tasks.filter((t) => !mine?.some((m) => m.title === t.title && m.suggestedDay === t.suggestedDay));
  if (closed || !sessions.length) return null;

  const answer = (take: boolean) => {
    if (take) {
      for (const t of sessions) addTask({ title: t.title, courseCode: t.courseCode, courseName: t.courseName || null, durationMinutes: t.durationMinutes, suggestedDay: t.suggestedDay, suggestedTime: t.suggestedTime, priority: t.priority, reason: t.reason });
      toast.success("أضفتها لأسبوعك. تلقاها في «وقتي».");
    }
    try {
      window.localStorage.setItem(keyOf(action), new Date().toISOString());
    } catch {
      /* it may be offered again */
    }
    setClosed(true);
  };

  return (
    <section aria-labelledby="offer-title" className="rounded-card border border-info-line bg-info-soft p-4 sm:px-5">
      <h2 id="offer-title" className="font-bold">معدلك يبغاله دفعة. أضيف لك جلسات هالأسبوع؟</h2>
      <ul className="mt-2 space-y-1 text-small">
        {sessions.map((t) => (
          <li key={`${t.suggestedDay}${t.suggestedTime}`}>
            <b>{t.courseName || t.title}</b>
            <span className="nums text-ink-muted">، {t.suggestedDay} {formatClock(t.suggestedTime)}، {lengthInWords(t.durationMinutes)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" size="sm" onClick={() => answer(true)}>أضفها لأسبوعي</Button>
        <Button variant="quiet" size="sm" onClick={() => answer(false)}>مو الحين</Button>
      </div>
    </section>
  );
}
