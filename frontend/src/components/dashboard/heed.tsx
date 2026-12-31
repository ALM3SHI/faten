"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { NextExam } from "@/components/time/parts";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { PageIcon } from "@/components/look/page-icon";
import { absenceNote } from "@/lib/today";
import { upcomingExams } from "@/lib/exams";
import { cn } from "@/lib/utils";
import { useExamsStore } from "@/store/examsStore";

/** What costs the student something to forget: the next exam, and the course closest to its absence limit, by name. */
export function Heed({ today }: { today: string }) {
  const exam = useExamsStore((s) => s.exams);
  const row = useAttendanceRows()[0];
  const note = row ? absenceNote(row.st) : null;
  const hasExam = upcomingExams(exam, today).length > 0;
  if (!note && !hasExam) return null;
  return (
    <div className={cn("grid gap-4", note && hasExam && "sm:grid-cols-2")}>
      <NextExam today={today} />
      {note && (
        <Link href="/attendance" prefetch={false} className="flex items-center gap-4 rounded-card border border-danger-line bg-danger-soft px-5 py-4 motion-fast transition-colors hover:border-danger-ink focus-ring">
          <PageIcon href="/attendance" className="size-9 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{row.name}</span>
            <span className="block text-small text-danger-ink">{note}</span>
          </span>
          <ChevronLeft className="size-4 shrink-0 text-ink-muted" aria-hidden />
        </Link>
      )}
    </div>
  );
}
