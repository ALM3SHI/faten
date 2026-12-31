"use client";

import dynamic from "next/dynamic";
import { CourseLink } from "@/components/course/course-link";
import { formatClock } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { EXAM_TYPE_LABELS, daysBetween, weekdayAr, whenLabel, type Exam } from "@/lib/exams";

// the menu code is heavier than the page: it follows, and its place is kept
const ExamMenu = dynamic(() => import("@/components/exams/exam-menu"), { ssr: false, loading: () => <span className="size-11 shrink-0" /> });

export function formatExamDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
}

export function ExamCard({
  exam,
  today,
  clash,
  onEdit,
  onDelete,
  onToggleDone,
}: {
  exam: Exam;
  today: string;
  clash?: "overlap" | "same_day";
  onEdit: () => void;
  onDelete: () => void;
  onToggleDone: () => void;
}) {
  const days = daysBetween(today, exam.date);
  const past = days < 0 || exam.done;
  const facts = [EXAM_TYPE_LABELS[exam.exam_type], exam.time && formatClock(exam.time), exam.location].filter(Boolean).join("، ").replace(/-/g, "\u2011"); // a room code stays on one line
  return (
    <li className={cn("flex items-center gap-4 px-4 py-3.5 sm:px-5", past && "text-ink-muted")}>
      <div className="w-12 shrink-0 text-center" aria-label={`${weekdayAr(exam.date)} ${formatExamDate(exam.date)}`}>
        <p className="nums text-heading font-extrabold">{Number(exam.date.slice(8))}</p>
        <p className="text-caption text-ink-muted">{formatExamDate(exam.date).split(" ")[1]}</p>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-bold">
          <CourseLink code={exam.course_code}>{exam.subject}</CourseLink>
        </h3>
        <p className="text-small text-ink-muted">
          {weekdayAr(exam.date)}، {facts}
        </p>
        {clash && (
          <p className={cn("mt-0.5 text-small font-semibold", clash === "overlap" ? "text-danger-ink" : "text-warning-ink")}>
            {clash === "overlap" ? "يتعارض مع اختبار ثاني" : "معه اختبار ثاني بنفس اليوم"}
          </p>
        )}
      </div>
      <p className={cn("shrink-0 text-small font-bold", past ? "text-ink-muted" : days <= 3 ? "text-danger-ink" : "text-info-ink")}>
        {exam.done ? "تم" : days < 0 ? "انتهى" : whenLabel(days)}
      </p>
      <ExamMenu exam={exam} onEdit={onEdit} onDelete={onDelete} onToggleDone={onToggleDone} />
    </li>
  );
}
