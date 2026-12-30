"use client";

import { CheckCircle2, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { CourseLink } from "@/components/course/course-link";
import { buttonClass } from "@/components/ds/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatClock } from "@/lib/agenda";
import { cn } from "@/lib/utils";
import { EXAM_TYPE_LABELS, daysBetween, weekdayAr, whenLabel, type Exam } from "@/lib/exams";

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
  const facts = [EXAM_TYPE_LABELS[exam.exam_type], exam.time && formatClock(exam.time), exam.location].filter(Boolean).join("، ");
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
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`خيارات ${exam.subject}`} className={buttonClass({ variant: "quiet", className: "size-11 px-0 text-ink-muted" })}>
          <MoreVertical aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem onClick={onToggleDone}>
            <CheckCircle2 aria-hidden /> {exam.done ? "رجّعه للقادمة" : "خلّصته"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onEdit}>
            <Pencil aria-hidden /> تعديل
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onDelete} className="text-danger-ink">
            <Trash2 aria-hidden /> حذف
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
