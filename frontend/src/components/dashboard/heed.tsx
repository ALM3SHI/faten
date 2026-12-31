"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { StartButton } from "@/components/plan/start-button";
import { NextExam } from "@/components/time/parts";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { PageIcon } from "@/components/look/page-icon";
import type { AgendaItem } from "@/lib/agenda";
import { courseKey } from "@/lib/courses";
import { absenceNote, sessionForExam } from "@/lib/today";
import { upcomingExams } from "@/lib/exams";
import { cn } from "@/lib/utils";
import { useExamsStore } from "@/store/examsStore";

/**
 * What costs the student something to forget: the next exam with today's
 * session for it, and the course closest to its absence limit. A course with a
 * lecture still to come today says it in that lecture's own row instead.
 */
export function Heed({ today, items, minute }: { today: string; items: AgendaItem[]; minute: number }) {
  const exams = useExamsStore((s) => s.exams);
  const row = useAttendanceRows()[0];
  const inRow = row && items.some((i) => i.kind === "lecture" && i.slot.course_code === row.code && i.end > minute);
  const note = row && !inRow ? absenceNote(row.st) : null;
  const exam = upcomingExams(exams, today)[0];
  if (!note && !exam) return null;
  const session = exam ? sessionForExam(items, exam.id, courseKey(exam.course_code), today) : null;
  return (
    <div className={cn("grid gap-4", note && exam && "lg:grid-cols-2")}>
      <NextExam
        today={today}
        action={
          session && (
            <StartButton task={session.task} sessionKey={session.key} size="sm" className="tap-area">
              ابدأ المراجعة
            </StartButton>
          )
        }
      />
      {note && (
        <Link href="/attendance" prefetch={false} className="flex items-center gap-4 rounded-card border border-danger-line bg-danger-soft px-5 py-4 motion-fast transition-colors hover:border-danger-ink focus-ring">
          <PageIcon href="/attendance" className="size-9 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{row.name}</span>
            <span className="block text-small text-danger-ink">{note}</span>
          </span>
          <ChevronLeft className="size-4 shrink-0 text-ink-muted" aria-hidden />
        </Link>
      )}
    </div>
  );
}
