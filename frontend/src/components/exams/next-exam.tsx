"use client";

import { countdown, dayKey, daysBetween, EXAM_TYPE_LABELS, weekdayAr, whenLabel, type Exam, type ExamStudyPlan } from "@/lib/exams";
import { formatClock } from "@/lib/agenda";
import { lengthInWords } from "@/lib/due";
import { useClock } from "@/lib/use-now";
import { formatExamDate } from "@/components/exams/exam-card";

/** The next exam, inside the page's opening picture: how far it is, and whether the study planned for it is enough. */
export function NextExam({ exam, coverage }: { exam: Exam; coverage?: ExamStudyPlan["coverage"][number] }) {
  const now = useClock();
  const c = countdown(exam, now);
  const days = daysBetween(dayKey(now), exam.date);
  const where = [`${weekdayAr(exam.date)} ${formatExamDate(exam.date)}`, exam.time && formatClock(exam.time), exam.location].filter(Boolean).join("، ");
  // from tomorrow on, the hours are what matters
  const hours = days <= 1 && exam.time ? lengthInWords(c.hours >= 3 ? c.hours * 60 : c.hours * 60 + c.minutes) : null;
  const [h, m] = (exam.time ?? "08:00").split(":").map(Number);
  const over = days < 0 || (days === 0 && now.getHours() * 60 + now.getMinutes() >= h * 60 + m + (exam.duration_minutes || 0));
  const studied = Object.values(exam.studied ?? {}).reduce((n, m) => n + m, 0);
  return (
    <div>
      <p className="text-small text-white/90">اختبارك القادم، {EXAM_TYPE_LABELS[exam.exam_type]}</p>
      <h2 className="text-heading font-bold">{exam.subject}</h2>
      <p className="nums mt-0.5 text-small text-white/90">{where}</p>
      {c.started && days <= 0 ? (
        <p className="mt-3 text-heading font-extrabold">{over ? "خلص الاختبار، عساه خير" : "بدأ الاختبار، بالتوفيق"}</p>
      ) : (
        <p className="mt-3" role="timer">
          <span className="nums text-title font-extrabold">{whenLabel(days)}</span>
          {hours && <span className="nums text-body">، باقي {hours}</span>}
        </p>
      )}
      {coverage && days > 0 && coverage.planned > 0 && (
        <p className="nums text-small text-white/90">
          مراجعتها في خطتك {lengthInWords(coverage.planned)}، {studied ? `خلّصت منها ${lengthInWords(Math.min(studied, coverage.planned))}` : "ما بديتها للحين"}.
        </p>
      )}
    </div>
  );
}
