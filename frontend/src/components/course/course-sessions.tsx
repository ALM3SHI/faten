"use client";

import { useMemo } from "react";
import Link from "next/link";
import { SectionHeader } from "@/components/ds/layout";
import { List, ListRow, Pill } from "@/components/ds/surface";
import { StartButton } from "@/components/plan/start-button";
import { buildAgenda, formatMinutes, isAppointment, weekDates } from "@/lib/agenda";
import { courseKey, type Course } from "@/lib/courses";
import { lengthInWords } from "@/lib/due";
import { useAgendaInput } from "@/lib/use-study-plan";

/** This week's study for the course: weekly sessions and reviews before its exam, from the plan in «وقتي». */
export function CourseSessions({ course, now }: { course: Course; now: Date }) {
  const input = useAgendaInput();
  const days = useMemo(() => weekDates(now), [now]);
  const sessions = days.flatMap((d) =>
    buildAgenda(d, input).flatMap((it) => (it.kind === "task" && !isAppointment(it.task) && courseKey(it.task.courseCode) === course.key ? [it] : [])),
  );
  if (input.tasks.length === 0 && sessions.length === 0) return null;
  return (
    <section aria-label="جلسات المذاكرة" className="space-y-3">
      <SectionHeader title="جلساتها هذا الأسبوع" action={<Link href="/time" prefetch={false} className="font-bold text-info-ink hover:underline">خطة الأسبوع</Link>} />
      {sessions.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong px-4 py-5 text-small text-ink-muted">خطتك هذا الأسبوع ما فيها جلسة لهذه المادة.</p>
      ) : (
        <List>
          {sessions.map(({ task, key, done, open, start }) => (
            <ListRow
              key={key}
              title={task.title}
              detail={`${task.suggestedDay}${open ? "" : ` ${formatMinutes(start)}`}، ${lengthInWords(task.durationMinutes)}`}
              trailing={done ? <Pill tone="success">خلّصتها</Pill> : <StartButton size="sm" task={task} sessionKey={key} aria-label={`ابدأ ${task.title}`} />}
            />
          ))}
        </List>
      )}
    </section>
  );
}
