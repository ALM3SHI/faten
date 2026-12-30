"use client";

/**
 * Exam timetable (/exams): the student's own exam dates with a live
 * countdown, clash warnings, and a study plan spread over the days before
 * each exam. The same exams are visible to the agent ("متى اختباري الجاي؟").
 */

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { ExamCard, formatExamDate } from "@/components/exams/exam-card";
import { NextExam } from "@/components/exams/next-exam";
import { ExamStudyPlanCard } from "@/components/exams/study-plan";
import { useHydrated } from "@/lib/use-hydrated";
import { useLatch } from "@/lib/use-latch";
import { dayKey, findConflicts, sortExams, upcomingExams, type Exam } from "@/lib/exams";
import { loadSync } from "@/lib/firebase/lazy";
import { toggleSession } from "@/lib/study-session";
import { useDailyMinutes, useStudyPlan } from "@/lib/use-study-plan";
import { useExamsStore } from "@/store/examsStore";
import { useProfileStore } from "@/store/profileStore";
import { PAGE } from "@/components/ds/layout";
import { Stage } from "@/components/look/stage";
import { cn } from "@/lib/utils";
import { Button as DsButton } from "@/components/ds/button";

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
    <div className="ds-page min-h-screen bg-canvas text-ink" dir="rtl">
      <Navbar />
      <main className={cn(PAGE, "space-y-8")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage art="exams" title="الاختبارات" hold="hourglass" text={upcoming.length === 0 && mounted ? "أضف مواعيدك، وأنا أحسب لك كم باقي وأوزّع مراجعتك قبلها." : undefined}>
            {mounted && upcoming.length > 0 && <NextExam exam={upcoming[0]} />}
            <DsButton onClick={openNew} className="mt-5 border-transparent text-brand">
              <Plus aria-hidden /> إضافة اختبار
            </DsButton>
          </Stage>
        </div>

        {!mounted ? (
          <div className="h-48 rounded-card bg-surface-sunken animate-pulse" />
        ) : upcoming.length === 0 ? null : (
          <>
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
              <h2 id="upcoming-title" className="text-heading font-bold">
                كل اختباراتك
              </h2>
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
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
          <details className="rounded-card border border-line bg-surface">
            <summary className="focus-ring cursor-pointer rounded-card px-5 py-4 font-bold">اختبارات سابقة ({past.length})</summary>
            <ul className="mt-3 divide-y divide-line border-t border-line">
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
