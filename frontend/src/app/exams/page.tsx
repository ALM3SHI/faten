"use client";

/**
 * Exam timetable (/exams): the student's own exam dates with a live
 * countdown, clash warnings, and a study plan spread over the days before
 * each exam. The same exams are visible to the agent ("متى اختباري الجاي؟").
 */

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, Plus } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ExamCard, formatExamDate } from "@/components/exams/exam-card";
import { NextExamHero } from "@/components/exams/next-exam";
import { ExamStudyPlanCard } from "@/components/exams/study-plan";
import { useHydrated } from "@/lib/use-hydrated";
import { useLatch } from "@/lib/use-latch";
import { dayKey, findConflicts, sortExams, upcomingExams, type Exam } from "@/lib/exams";
import { loadSync } from "@/lib/firebase/lazy";
import { toggleSession } from "@/lib/study-session";
import { useDailyMinutes, useStudyPlan } from "@/lib/use-study-plan";
import { useExamsStore } from "@/store/examsStore";
import { useProfileStore } from "@/store/profileStore";

const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });
const ExamFormDialog = dynamic(() => import("@/components/exams/exam-form").then((m) => m.ExamFormDialog), { ssr: false });

export default function ExamsPage() {
  const mounted = useHydrated();
  const exams = useExamsStore((s) => s.exams);
  const addExam = useExamsStore((s) => s.addExam);
  const updateExam = useExamsStore((s) => s.updateExam);
  const removeExam = useExamsStore((s) => s.removeExam);
  const view = useStudyPlan();
  const dailyMinutes = useDailyMinutes();
  const setPreferences = useProfileStore((s) => s.setPreferences);

  const [formOpen, setFormOpen] = useState(false);
  const formMounted = useLatch(formOpen);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const confirmMounted = useLatch(!!deleting);

  // Pick up exams the agent added since sign-in.
  useEffect(() => {
    loadSync().then((m) => m.refreshExams()).catch((err) => console.warn("[exams] refresh failed:", err));
  }, []);

  const today = mounted ? dayKey(new Date()) : "";
  const upcoming = useMemo(() => (today ? upcomingExams(exams, today) : []), [exams, today]);
  const past = useMemo(
    () => (today ? sortExams(exams.filter((e) => e.done || e.date < today)).reverse() : []),
    [exams, today],
  );
  const conflicts = useMemo(() => findConflicts(upcoming), [upcoming]);
  const clashOf = (id: string) =>
    conflicts.find((c) => c.kind === "overlap" && c.exams.some((e) => e.id === id))?.kind ??
    conflicts.find((c) => c.exams.some((e) => e.id === id))?.kind;

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink pb-28" dir="rtl">
      <Navbar />
      <main className="container mx-auto pt-24 px-4 max-w-4xl space-y-6">
        <SectionTabs />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-title font-bold flex items-center gap-3">
              <CalendarClock className="w-8 h-8 text-info-ink" aria-hidden />
              الاختبارات
            </h1>
            <p className="text-ink-muted text-small mt-1">
              مواعيد اختباراتك، كم باقي لكل واحد، وخطة مذاكرة موزعة قبلها. تقدر تسأل فطن: «متى اختباري الجاي؟»
            </p>
          </div>
          <Button onClick={openNew} className="rounded-card h-11 bg-brand hover:bg-brand-hover text-on-brand gap-2">
            <Plus className="w-4 h-4" aria-hidden />
            إضافة اختبار
          </Button>
        </div>

        {!mounted ? (
          <div className="h-48 rounded-card bg-surface-sunken animate-pulse" />
        ) : upcoming.length === 0 ? (
          <Card className="border border-line bg-surface shadow-card rounded-card p-10 text-center space-y-4">
            <CalendarClock className="w-12 h-12 mx-auto text-info-ink" aria-hidden />
            <h2 className="text-heading font-bold">ما في اختبارات قادمة</h2>
            <p className="text-small text-ink-muted max-w-md mx-auto leading-7">
              أضف مواعيد اختباراتك من جدول الاختبارات الرسمي — أو قلها لفطن في الدردشة وبيسجّلها لك.
            </p>
            <Button onClick={openNew} className="rounded-control bg-brand hover:bg-brand-hover text-on-brand gap-2">
              <Plus className="w-4 h-4" aria-hidden />
              أضف أول اختبار
            </Button>
          </Card>
        ) : (
          <>
            <NextExamHero exam={upcoming[0]} />

            {conflicts.length > 0 && (
              <div role="alert" className="space-y-2">
                {conflicts.map((c) => (
                  <p
                    key={c.exams.map((e) => e.id).join("|")}
                    className={
                      c.kind === "overlap"
                        ? "flex items-start gap-2 text-small font-bold text-danger-ink bg-danger-soft border border-danger-line rounded-card p-3"
                        : "flex items-start gap-2 text-small font-bold text-warning-ink bg-warning-soft border border-warning-line rounded-card p-3"
                    }
                  >
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
                    {c.kind === "overlap"
                      ? `تعارض: ${c.exams[0].subject} و${c.exams[1].subject} في نفس الوقت (${formatExamDate(c.date)}) — راجع القسم.`
                      : `${c.exams[0].subject} و${c.exams[1].subject} في نفس اليوم (${formatExamDate(c.date)}).`}
                  </p>
                ))}
              </div>
            )}

            <section aria-labelledby="upcoming-title" className="space-y-3">
              <h2 id="upcoming-title" className="text-subheading font-bold">
                القادمة ({upcoming.length})
              </h2>
              <ul className="space-y-3">
                {upcoming.map((e) => (
                  <ExamCard
                    key={e.id}
                    exam={e}
                    today={today}
                    clash={clashOf(e.id)}
                    onEdit={() => {
                      setEditing(e);
                      setFormOpen(true);
                    }}
                    onDelete={() => setDeleting(e)}
                    onToggleDone={() => updateExam(e.id, { done: !e.done })}
                  />
                ))}
              </ul>
            </section>

            {view.exams.days.length > 0 && (
              <ExamStudyPlanCard
                view={view}
                today={today}
                dailyMinutes={dailyMinutes}
                onDailyMinutes={(m) => setPreferences({ dailyStudyMinutes: m })}
                onToggle={toggleSession}
              />
            )}
          </>
        )}

        {mounted && past.length > 0 && (
          <details className="rounded-card border border-line p-4">
            <summary className="cursor-pointer font-bold text-small">اختبارات سابقة ({past.length})</summary>
            <ul className="space-y-3 mt-3">
              {past.map((e) => (
                <ExamCard
                  key={e.id}
                  exam={e}
                  today={today}
                  onEdit={() => {
                    setEditing(e);
                    setFormOpen(true);
                  }}
                  onDelete={() => setDeleting(e)}
                  onToggleDone={() => updateExam(e.id, { done: !e.done })}
                />
              ))}
            </ul>
          </details>
        )}
      </main>

      {formMounted && (
        <ExamFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          initial={editing}
          others={exams}
          onSave={(input) => (editing ? updateExam(editing.id, input) : addExam(input))}
        />
      )}
      {confirmMounted && (
        <ConfirmDialog
          open={!!deleting}
          onOpenChange={(o) => !o && setDeleting(null)}
          title="حذف الاختبار؟"
          description={deleting ? `سيُحذف اختبار ${deleting.subject} من جدولك على كل أجهزتك.` : ""}
          confirmLabel="حذف"
          destructive
          onConfirm={() => deleting && removeExam(deleting.id)}
        />
      )}
    </div>
  );
}
