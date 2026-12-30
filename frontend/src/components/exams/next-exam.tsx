"use client";

import { useEffect, useState } from "react";
import { countdown, EXAM_TYPE_LABELS, weekdayAr, type Exam } from "@/lib/exams";
import { formatClock } from "@/lib/agenda";
import { count } from "@/lib/format-date";
import { formatExamDate } from "@/components/exams/exam-card";

/** How long until the next exam, in the largest unit that still says something. */
export function timeLeft({ days, hours, minutes }: { days: number; hours: number; minutes: number }): string {
  const d = count(days, "يوم", "أيام", "يومين");
  const h = count(hours, "ساعة", "ساعات", "ساعتين");
  const m = count(minutes, "دقيقة", "دقايق", "دقيقتين");
  if (days >= 3) return d;
  if (days > 0) return hours ? `${d} و${h}` : d;
  if (hours > 0) return minutes ? `${h} و${m}` : h;
  return m;
}

/** The next exam, inside the page's opening picture (ticks every 30 s). */
export function NextExam({ exam }: { exam: Exam }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const c = countdown(exam, now);
  const where = [`${weekdayAr(exam.date)} ${formatExamDate(exam.date)}`, exam.time && formatClock(exam.time), exam.location].filter(Boolean).join("، ");
  return (
    <div>
      <p className="text-small text-white/90">اختبارك القادم، {EXAM_TYPE_LABELS[exam.exam_type]}</p>
      <h2 className="text-heading font-bold">{exam.subject}</h2>
      <p className="mt-0.5 text-small text-white/90">{where}</p>
      {c.started ? (
        <p className="mt-3 text-heading font-extrabold">بدأ الاختبار، بالتوفيق</p>
      ) : (
        <p className="mt-3" role="timer" aria-label={`باقي ${timeLeft(c)}`}>
          <span className="text-body">باقي </span>
          <span className="nums text-title font-extrabold">{timeLeft(c)}</span>
        </p>
      )}
    </div>
  );
}
