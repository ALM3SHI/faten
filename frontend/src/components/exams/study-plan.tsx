"use client";

import { useState } from "react";
import { Button } from "@/components/ds/button";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Circle, Repeat } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatClock, formatMinutes } from "@/lib/agenda";
import { minutesLabel, weekdayAr } from "@/lib/exams";
import type { Review, StudyPlanView, WeeklyForExam } from "@/lib/study-plan";
import { taskKey } from "@/store/planStore";
import { formatExamDate } from "@/components/exams/exam-card";

const DAILY_CHOICES = [60, 120, 180, 240, 300, 360];
/** Days shown before «عرض كل الأيام»; the rest are one tap away. */
const VISIBLE_DAYS = 3;

export function ExamStudyPlanCard({
  view,
  today,
  dailyMinutes,
  onDailyMinutes,
  onToggle,
}: {
  view: StudyPlanView;
  today: string;
  dailyMinutes: number;
  onDailyMinutes: (m: number) => void;
  onToggle: (key: string) => void;
}) {
  const plan = view.exams;
  const tight = plan.coverage.filter((c) => plan.tight.includes(c.examId) && !plan.days.some((d) => d.date === today && d.examsToday.some((e) => e.id === c.examId)));
  const [showAll, setShowAll] = useState(false);
  const days = showAll ? plan.days : plan.days.slice(0, VISIBLE_DAYS);
  const hidden = plan.days.length - days.length;
  return (
    <Card className="space-y-5 rounded-card border border-line bg-surface p-5 md:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-heading font-bold">خطة المذاكرة قبل الاختبارات</h2>
          <p className="text-small text-ink-muted mt-1">
            وقت أكثر للأقرب والأثقل، ومراجعة نهائية في اليوم الذي قبل كل اختبار. موزّعة حول جلسات أسبوعك، وتلقاها بأوقاتها في{" "}
            <Link href="/time" prefetch={false} className="font-bold text-info-ink hover:underline">وقتي</Link>.
          </p>
        </div>
        <label className="text-small font-bold flex items-center gap-2">
          وقتي اليومي
          <select
            value={dailyMinutes}
            onChange={(e) => onDailyMinutes(Number(e.target.value))}
            className="h-10 rounded-control px-3 border bg-surface border-line"
          >
            {DAILY_CHOICES.map((m) => (
              <option key={m} value={m}>{minutesLabel(m)}</option>
            ))}
          </select>
        </label>
      </div>

      {tight.length > 0 && (
        <p className="flex items-start gap-2 text-small font-bold text-warning-ink bg-warning-soft border border-warning-line rounded-card p-3">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
          الوقت ضيق لـ {tight.map((t) => t.subject).join("، ")}. زد وقتك اليومي أو ابدأ بالأهم.
        </p>
      )}

      <ol className="divide-y divide-line" id="exam-plan-days">
        {days.map((day) => (
          <li key={day.date} className="py-4 first:pt-0">
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className={cn("font-bold", day.date === today && "text-info-ink")}>
                {day.date === today ? "اليوم" : weekdayAr(day.date)} · {formatExamDate(day.date)}
              </span>
              {day.examsToday.length > 0 && (
                <span className="text-caption font-bold text-danger-ink">
                  اختبار: {day.examsToday.map((e) => e.subject).join("، ")}
                </span>
              )}
            </div>
            <DaySessions reviews={view.reviews.get(day.date) ?? []} weekly={view.weeklyFor(day.date)} onToggle={onToggle} />
          </li>
        ))}
      </ol>
      {(hidden > 0 || showAll) && plan.days.length > VISIBLE_DAYS && (
        <Button variant="bare"
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          aria-controls="exam-plan-days"
          className="w-full rounded-control border border-line py-2.5 text-small font-bold text-info-ink hover:bg-info-soft"
        >
          {showAll ? "عرض أقرب الأيام فقط" : `عرض كل الأيام (${plan.days.length})`}
        </Button>
      )}
    </Card>
  );
}

/** A day's reviews to tick off, and the weekly sessions that already count for an exam. */
function DaySessions({ reviews, weekly, onToggle }: { reviews: Review[]; weekly: WeeklyForExam[]; onToggle: (key: string) => void }) {
  if (reviews.length + weekly.length === 0) return <p className="text-caption text-ink-muted">بالتوفيق في اختبارك</p>;
  return (
    <ul className="space-y-1.5">
      {reviews.map((r) => (
        <li key={r.key}>
          <Button variant="bare"
            type="button"
            onClick={() => onToggle(r.key)}
            aria-pressed={r.done}
            className="w-full flex items-center gap-3 text-right rounded-control px-3 py-2 hover:bg-surface-sunken"
          >
            {r.done ? (
              <CheckCircle2 className="w-5 h-5 text-success-ink shrink-0" aria-hidden />
            ) : (
              <Circle className="w-5 h-5 text-ink-muted shrink-0" aria-hidden />
            )}
            <span className={cn("flex-1 text-small font-bold", r.done && "line-through text-ink-muted")}>
              {r.finalReview ? "مراجعة نهائية: " : ""}
              {r.name}
            </span>
            <span className="text-caption font-bold text-ink-muted">{r.placed ? `${formatMinutes(r.start)}، ` : ""}{minutesLabel(r.minutes)}</span>
          </Button>
        </li>
      ))}
      {weekly.map(({ task }) => (
        <li key={taskKey(task)} className="flex items-center gap-3 px-3 py-2">
          <Repeat className="w-5 h-5 text-ink-muted shrink-0" aria-hidden />
          <span className="flex-1 text-small">
            {task.title} <span className="text-ink-muted">من خطة أسبوعك</span>
          </span>
          <span className="text-caption font-bold text-ink-muted">{formatClock(task.suggestedTime)}، {minutesLabel(task.durationMinutes)}</span>
        </li>
      ))}
    </ul>
  );
}
