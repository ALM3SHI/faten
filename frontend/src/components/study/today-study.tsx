"use client";

import { useRouter } from "next/navigation";
import { GraduationCap, MessageCircleQuestion, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/ds/button";
import { minutesLabel } from "@/lib/exams";
import { reviewQueue } from "@/lib/review-queue";
import type { StudyPick } from "@/lib/study-today";
import { cn } from "@/lib/utils";

/** «وش نذاكر اليوم»: one thing to start with, and what may come after it (lib/study-today.ts). */
export function TodayStudy({ picks, exam, onPack }: { picks: StudyPick[]; exam: string | null; onPack: (id: string) => void }) {
  const router = useRouter();
  const go = (p: StudyPick) => {
    reviewQueue.set(p.then ?? []);
    if (p.href) return router.push(p.href);
    if (p.pack) return onPack(p.pack);
    document.getElementById("study-file")?.click();
  };
  const [first, ...rest] = picks;
  return (
    <section data-fennec="study-today" aria-labelledby="today-title" className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="space-y-5 bg-info-soft p-5 sm:p-6">
        <div className="space-y-1">
          <h2 id="today-title" className="text-title font-bold">وش نذاكر اليوم؟</h2>
          {exam && <p className="text-small text-ink-muted">{exam}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-heading font-bold" dir="auto">{first.title}</p>
            <p className="text-small text-ink-muted">{[first.why, first.minutes ? `حوالي ${minutesLabel(first.minutes)}` : null].filter(Boolean).join(". ")}</p>
            {first.mastered !== null && <Bar share={first.mastered} className="mt-3 max-w-sm" />}
          </div>
          <Button variant="primary" onClick={() => go(first)} className="px-7">
            {first.action}
          </Button>
        </div>
      </div>
      {rest.length > 0 && (
        <ul className="divide-y divide-line">
          {rest.map((p) => (
            <li key={p.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold" dir="auto">{p.title}</p>
                <p className="text-small text-ink-muted">{[p.why, p.minutes ? minutesLabel(p.minutes) : null].filter(Boolean).join(". ")}</p>
              </div>
              <Button size="sm" onClick={() => go(p)} className="shrink-0">
                {p.action}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Bar({ share, className }: { share: number; className?: string }) {
  const n = Math.round(share * 100);
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface" aria-hidden>
        <span className="block h-full rounded-full bg-brand" style={{ width: `${n}%` }} />
      </span>
      <span className="text-caption text-ink-muted">أتقنت {n}%</span>
    </span>
  );
}

const OUT = [
  { icon: GraduationCap, title: "أشرحها لك من شرائحها", text: "موضوع موضوع، بالرسم والمثال." },
  { icon: MessageCircleQuestion, title: "أسألك وأفهم غلطك", text: "إذا غلطت أشرحها بطريقة ثانية." },
  { icon: Trophy, title: "أختبرك فيها كاملة", text: "اختبار شامل يوريك وين ضعفك." },
  { icon: RotateCcw, title: "أرجع لك قبل ما تنساها", text: "سؤال من كل موضوع في وقته." },
];

/** What فطن makes of a file: what the tutor really does (backend/services/tutor), before one is given to it. */
export function WhatComesOut() {
  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <h2 className="font-bold">عطني الملف، وأنا:</h2>
      <ul className="mt-3 grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {OUT.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon className="mt-1 size-5 shrink-0 text-info-ink" aria-hidden />
            <span>
              <span className="block text-small font-bold">{title}</span>
              <span className="block text-small text-ink-muted">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
