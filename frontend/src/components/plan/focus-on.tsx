"use client";

import { useMemo } from "react";
import { StartButton } from "@/components/plan/start-button";
import { buildAgenda, formatMinutes, isAppointment } from "@/lib/agenda";
import { count } from "@/lib/format-date";
import { useNow } from "@/lib/use-now";
import { useAgendaInput } from "@/lib/use-study-plan";

/** Today's sessions still to do, each one press from the timer; with none, the rule of it. */
export function FocusOn({ active, rule }: { active: string | null; rule: string }) {
  const input = useAgendaInput();
  const now = useNow();
  const today = useMemo(() => (now ? buildAgenda(now, input) : []), [now, input]);
  const left = today.flatMap((i) => (i.kind === "task" && !isAppointment(i.task) && !i.done && i.key !== active ? [i] : []));
  return (
    <section aria-labelledby="focus-on" className="space-y-3">
      <div>
        <h2 id="focus-on" className="text-heading font-bold">{left.length ? "على وش تركز؟" : "ابدأ على اللي تبي"}</h2>
        <p className="text-small text-ink-muted">{rule}</p>
      </div>
      {left.length > 0 && (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface shadow-card">
          {left.map((i) => (
            <li key={i.key} className="flex items-center gap-4 px-5 py-3.5">
              <span className="nums w-16 shrink-0 text-small font-semibold">{i.open ? "أي وقت" : formatMinutes(i.start)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{i.task.title}</span>
                <span className="block text-small text-ink-muted">{[i.task.courseName, count(i.task.durationMinutes, "دقيقة", "دقايق")].filter(Boolean).join("، ")}</span>
              </span>
              <StartButton size="sm" task={i.task} sessionKey={i.key} className="shrink-0" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
