"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { buttonClass } from "@/components/ds/button";
import { cn } from "@/lib/utils";
import { usePlanStore } from "@/store/planStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

/**
 * A new student's day: three things to give, and what each gives back. The
 * timetable first: everyone has one, and the day is made of it. A first-year
 * has no record yet, so it says who it is for.
 */
export function FirstSteps() {
  const record = useTranscriptStore((s) => s.completedCourses.length + s.currentCourses.length > 0);
  const schedule = useScheduleStore((s) => s.schedule.length > 0);
  const plan = usePlanStore((s) => Boolean(s.plan?.tasks.length));
  const steps = [
    { title: "جدولك", gives: "وأذكّرك بمحاضراتك وأحسب لك غيابك. صورة، أو ملف، أو بيدك", action: "أضفه", href: "/schedule", done: schedule },
    { title: "سجلك الأكاديمي", gives: "إذا خلّصت فصل قبل: أعرف معدلك وكم باقي لك", action: "ارفعه", href: "/transcript", done: record },
    { title: "خطة أسبوعك", gives: "وأوزّع مذاكرتك على وقت فراغك", action: "ابنِها", href: "/time", done: plan },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <section aria-labelledby="steps-title" className="flex flex-col rounded-dialog border border-line bg-surface p-5 shadow-card sm:p-6">
      <h2 id="steps-title" className="text-heading font-bold">عطني ثلاث أشياء</h2>
      <ol className="mt-2 flex flex-1 flex-col justify-evenly">
        {steps.map((s, i) => (
          <li key={s.href} className="flex items-center gap-4 border-t border-line py-4 first:border-t-0">
            <span className={cn("nums flex size-9 shrink-0 items-center justify-center rounded-full font-bold", s.done ? "bg-success-soft text-success-ink" : i === next ? "bg-brand text-on-brand" : "border border-line-strong text-ink-muted")} aria-hidden>
              {s.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block font-bold", s.done && "text-ink-muted")}>
                {s.title}
                {s.done && <span className="sr-only">: وصل</span>}
              </span>
              <span className="block text-small text-ink-muted">{s.gives}</span>
            </span>
            {!s.done && (
              <Link href={s.href} prefetch={false} aria-label={`${s.action}: ${s.title}`} className={buttonClass({ size: "sm" })}>
                {s.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
