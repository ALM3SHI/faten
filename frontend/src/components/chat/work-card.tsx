"use client";

/**
 * فطن at work on an answer, where the answer will be. Until a tool runs there
 * is a line of text and nothing else: he has nothing in his hands yet. With the
 * first tool he is at his desk, his paws doing what the agent is doing (a book
 * for the rules, a calculator for the absences), each finished step a sheet on
 * the pile. The steps, and how each went, are the server's (lib/work.ts). The
 * answer's first word takes his place.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { PageIcon } from "@/components/look/page-icon";
import { jobOf, type Step } from "@/lib/work";
import { useCompanion } from "@/store/companionStore";
import { cn } from "@/lib/utils";

const DeskCanvas = dynamic(() => import("@/components/fennec/desk-canvas"), { ssr: false });

export function WorkCard({ steps, waking }: { steps: Step[]; /** The server is waking up: say so, it is slow this once. */ waking: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const last = steps.at(-1);
  /** Every step has come back: he writes. */
  const writing = last?.ok !== undefined;
  // a phone's page is short: he stays in sight as steps are added
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [steps.length, writing]);

  return (
    <div ref={box} className="flex w-full items-end gap-2 sm:gap-5">
      {last && <Desk tool={writing ? "type" : jobOf(last.tool).hands} done={steps.filter((s) => s.ok).length} />}
      <ul role="status" aria-label="فطن يشتغل" className={cn("min-w-0 flex-1 space-y-2 text-small", last && "pb-2")}>
        {!last && <Line live>{waking ? "فطن يصحى… أول رد بعد فترة هدوء ياخذ لين دقيقة." : "أفهم سؤالك…"}</Line>}
        {steps.map((s, i) => (
          <Line key={`${s.tool}-${i}`} live={i === steps.length - 1 && !writing} ok={s.ok}>
            {jobOf(s.tool).doing}
            {s.about && <span className="font-normal text-ink-muted" dir="auto"> «{s.about}»</span>}
            {s.ok === false ? <span className="font-semibold text-warning-ink">: ما ضبطت</span> : i === steps.length - 1 && !writing && "…"}
          </Line>
        ))}
        {writing && <Line live>أكتب لك الجواب…</Line>}
      </ul>
    </div>
  );
}

function Line({ live = false, ok, children }: { live?: boolean; ok?: boolean; children: React.ReactNode }) {
  return (
    <li className={cn("flex items-start gap-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1", live ? "font-semibold text-ink" : "text-ink-muted")}>
      <span className="mt-1 flex size-4 shrink-0 items-center justify-center" aria-hidden>
        {ok ? <Check className="size-4 text-success-ink" /> : ok === false ? <X className="size-4 text-warning-ink" /> : <span className={cn("size-2 rounded-full", live ? "bg-brand motion-safe:animate-pulse" : "bg-line-strong")} />}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** He himself: the one on the page is here for as long as this is. */
function Desk({ tool, done }: { tool: ReturnType<typeof jobOf>["hands"]; done: number }) {
  // it is only ever made after a press, in the browser
  const [size] = useState(() => (window.innerWidth < 640 ? 100 : 126));
  useEffect(() => {
    useCompanion.setState({ working: true });
    return () => {
      useCompanion.setState({ working: false });
    };
  }, []);
  return (
    <div className="shrink-0" style={{ width: size * 1.56, height: size * 1.06 }}>
      <DeskCanvas tool={tool} done={done} size={size} />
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
