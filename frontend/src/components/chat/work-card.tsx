"use client";

/**
 * فطن at work on an answer, where the answer will be: at his desk, his paws
 * doing what the agent is doing (a book for the rules, a calculator for the
 * absences, the keyboard while he writes), each finished step a sheet on the
 * pile. The steps are the server's (lib/work.ts); none is made up.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { PageIcon } from "@/components/look/page-icon";
import { jobOf, type Step } from "@/lib/work";
import { useCompanion } from "@/store/companionStore";
import { cn } from "@/lib/utils";

const DeskCanvas = dynamic(() => import("@/components/fennec/desk-canvas"), { ssr: false });

export function WorkCard({ steps, writing, waking }: { steps: Step[]; /** The answer is coming out above him. */ writing: boolean; /** The server is waking up: say so, it is slow this once. */ waking: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // it is only ever made after a press, in the browser
  const [size] = useState(() => (window.innerWidth < 640 ? 100 : 126));
  const now = steps.at(-1);

  useEffect(() => {
    useCompanion.setState({ working: true });
    return () => {
      useCompanion.setState({ working: false });
    };
  }, []);
  // a phone's page is short: he stays in sight as steps are added
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [steps.length, writing]);

  return (
    <div ref={box} className="flex w-full items-end gap-2 sm:gap-5">
      <div className="shrink-0" style={{ width: size * 1.56, height: size * 1.06 }}>
        <DeskCanvas tool={writing ? "type" : now ? jobOf(now.tool).hands : "write"} done={writing ? steps.length : Math.max(0, steps.length - 1)} size={size} />
      </div>
      <ul role="status" aria-label="فطن يشتغل" className="min-w-0 flex-1 space-y-2 pb-2 text-small">
        {writing ? (
          <li className="font-semibold">أكتب لك الجواب…</li>
        ) : (
          steps.length === 0 && <li className="font-semibold">{waking ? "فطن يصحى… أول رد بعد فترة هدوء ياخذ لين دقيقة." : "أفهم سؤالك…"}</li>
        )}
        {!writing &&
          steps.map((s, i) => {
            const live = i === steps.length - 1;
            return (
              <li key={`${s.tool}-${i}`} className={cn("flex items-start gap-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1", live ? "font-semibold text-ink" : "text-ink-muted")}>
                <span className="mt-1 flex size-4 shrink-0 items-center justify-center" aria-hidden>
                  {live ? <span className="size-2 rounded-full bg-brand motion-safe:animate-pulse" /> : <Check className="size-4 text-success-ink" />}
                </span>
                <span className="min-w-0">
                  {jobOf(s.tool).doing}
                  {s.about && <span className="font-normal text-ink-muted" dir="auto"> «{s.about}»</span>}
                  {live && "…"}
                </span>
              </li>
            );
          })}
      </ul>
    </div>
  );
}

/** Under a question, what its answer was made of; opened, each step and what it looked for. */
export function WorkTrace({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  const names = [...new Set(steps.map((s) => jobOf(s.tool).done))];
  const changed = steps.some((s) => jobOf(s.tool).changed);
  return (
    <details className="group max-w-full text-small text-ink-muted">
      <summary className="focus-ring flex w-fit max-w-full cursor-pointer list-none items-center gap-2 rounded-control py-1 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex -space-x-1.5 space-x-reverse" aria-hidden>
          {[...new Set(steps.map((s) => jobOf(s.tool).sign))].slice(0, 3).map((href) => (
            <span key={href} className="flex size-6 items-center justify-center rounded-full border border-line bg-surface">
              <PageIcon href={href} className="size-4" />
            </span>
          ))}
        </span>
        <span className="min-w-0 truncate">
          {changed ? "فطن سوّى: " : "فطن راجع: "}
          <span className="font-semibold">{names.join("، ")}</span>
        </span>
      </summary>
      <ul className="mt-1.5 space-y-1.5 border-s-2 border-line ps-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-2">
            <Check className="mt-1 size-3.5 shrink-0 text-success-ink" aria-hidden />
            <span>
              {jobOf(s.tool).done}
              {s.about && <span dir="auto"> «{s.about}»</span>}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
