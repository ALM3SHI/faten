"use client";

/**
 * Academic advisor (/advisor) — «المرشد الأكاديمي».
 *
 * The plan, eligibility, scenarios and risks are computed on the server
 * from the official UQU study plan and the student's own record
 * (backend/services/advisor). This page shows them, lets the student set
 * their goals, and keeps every uncertainty visible.
 */

import { useCallback, useEffect, useState } from "react";
import { GraduationCap, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PanelTabs } from "@/components/ui/panel-tabs";
import { SetupForm } from "@/components/advisor/setup-form";
import { NextTermPanel } from "@/components/advisor/next-term";
import { ScenariosPanel } from "@/components/advisor/scenarios";
import { RisksPanel } from "@/components/advisor/risks";
import { AskAdvisor, InstructorsPanel, MajorsCompare, ScheduleChecker } from "@/components/advisor/tools";
import { EquivalenceList, FitAlert, StandingCard } from "@/components/advisor/evidence";
import { ApiError } from "@/lib/api";
import {
  CONFIDENCE_LABEL,
  STRATEGY_LABEL,
  VERIFICATION_LABEL,
  advisorApi,
  type AdvisorRun,
  type AdvisorSettings,
  type ProgramSummary,
} from "@/lib/advisor";
import { toast } from "@/lib/toast";
import { useTranscriptStore } from "@/store/transcriptStore";
import { EmptyState, ErrorState } from "@/components/ds/states";
import { Button as DsButton, buttonClass } from "@/components/ds/button";
import { PAGE } from "@/components/ds/layout";
import { Stage } from "@/components/look/stage";
import { cn } from "@/lib/utils";

type Status = "loading" | "ready" | "error";

export default function AdvisorPage() {
  const [status, setStatus] = useState<Status>("loading");
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [settings, setSettings] = useState<AdvisorSettings>({});
  const [run, setRun] = useState<AdvisorRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const hasTranscript = useTranscriptStore((s) => s.completedCourses.length > 0);

  const analyze = useCallback(async () => {
    setBusy(true);
    try {
      const r = await advisorApi.analyze();
      setRun(r);
      setEditing(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setEditing(true);
      toast.error(e instanceof ApiError ? e.message : "تعذّر حساب الخطة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [cat, s, latest] = await Promise.all([advisorApi.catalog(), advisorApi.settings(), advisorApi.latest()]);
        if (!alive) return;
        setPrograms(cat.programs);
        setSettings(s);
        setRun(latest.run);
        setEditing(!latest.run && !s.program_id);
        setStatus("ready");
      } catch {
        if (alive) setStatus("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const save = async (next: AdvisorSettings) => {
    setBusy(true);
    try {
      setSettings(await advisorApi.saveSettings(next));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "تعذّر حفظ الإعدادات.");
      setBusy(false);
      return;
    }
    await analyze();
  };

  const detected = run?.program.source === "record" ? run.program.id : null;
  const planOk = run?.plan_applicable !== false;
  const graduated = run?.record_status?.status === "graduated" || run?.record_status?.status === "likely_graduated";
  const otherEdition = run?.curriculum_fit?.verdict === "other_edition" || run?.curriculum_fit?.verdict === "mismatch";

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink" dir="rtl">
      <Navbar />
      <main className={cn(PAGE, "space-y-6")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage
            art="advisor"
            title="المرشد الأكاديمي"
            hold="telescope"
            text={
              run && planOk
                ? `المسار المقترح: ${STRATEGY_LABEL[run.recommended_strategy]}. تخرّجك المحسوب ${run.scenarios[run.recommended_strategy].graduation_label ?? "غير محدد"}.`
                : "وش تسجّل الفصل القادم، ومتى تتخرج، ووش المخاطر. محسوبة من خطتك الرسمية وسجلك."
            }
          >
            {status === "ready" && (
              <div className="flex flex-wrap gap-2">
                <DsButton onClick={analyze} loading={busy} className="border-transparent text-brand">
                  {!busy && <RefreshCw aria-hidden />}
                  {run ? "أعد التحليل" : "حلّل وضعي"}
                </DsButton>
                {run && (
                  <DsButton variant="quiet" onClick={() => setEditing((v) => !v)} className="border-white/40 text-white hover:bg-white/15">
                    {editing ? "إخفاء الإعدادات" : "بياناتك وأهدافك"}
                  </DsButton>
                )}
              </div>
            )}
          </Stage>
        </div>

        {status === "loading" && <div className="h-48 rounded-card bg-surface-sunken animate-pulse" aria-busy="true" />}
        {status === "error" && (
          <ErrorState title="ما قدرنا نفتح المرشد" onRetry={() => window.location.reload()} />
        )}

        {status === "ready" && editing && (
          <SetupForm programs={programs} initial={settings} detectedProgram={detected} saving={busy} onSave={save} />
        )}

        {status === "ready" && !run && !editing && (
          <EmptyState
            mood={hasTranscript ? "happy" : "listen"}
            title={hasTranscript ? "سجلك جاهز" : "نحتاج سجلك الأكاديمي أولاً"}
            text={
              hasTranscript
                ? "اضغط «حلّل وضعي» ونحسب لك وش تسجّل الفصل القادم ومتى تتخرج."
                : "نعرف منه المقررات اللي اجتزتها. ارفعه مرة وحدة، ونرجعك هنا."
            }
            action={
              hasTranscript ? undefined : (
                <Link href="/transcript?next=/advisor" className={buttonClass({ variant: "primary" })}>
                  ارفع سجلك الأكاديمي
                </Link>
              )
            }
          />
        )}

        {status === "ready" && run && (
          <>
            {run.program_conflict && (
              <p role="alert" className="rounded-card border border-warning-line bg-warning-soft p-4 text-small leading-7 flex flex-wrap items-center gap-2">
                <span className="font-bold">{run.program_conflict.message}</span>
                <Button variant="outline" size="sm" className="rounded-control" onClick={() => setEditing(true)}>
                  بياناتك وأهدافك
                </Button>
              </p>
            )}
            <PanelTabs
              label="المرشد الأكاديمي"
              defaultValue="status"
              tabs={[
                {
                  value: "status",
                  label: "وضعك",
                  content: (
            <Card className="space-y-6 border-0 bg-transparent p-0 shadow-none">
              {run.summary && (
                <div className="space-y-2">
                  <h2 className="text-heading font-bold">وش أسوي؟</h2>
                  <p className="text-body">{run.summary.what}</p>
                  {run.summary.next_steps.length > 0 && <p className="text-small text-ink-muted">{run.summary.next_steps.join(" ")}</p>}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-4 text-center">
                <Stat label="التخصص" value={run.program.name} hint={`خطة ${VERIFICATION_LABEL[run.curriculum.verification]}`} />
                <Stat
                  label="المعدل"
                  value={run.profile.gpa !== null ? run.profile.gpa.toFixed(2) : "—"}
                  hint={run.profile.gpa_source === "record_field" ? "من بيانات سجلك المحفوظة" : "محسوب من مقررات سجلك"}
                />
                {otherEdition || graduated ? (
                  <Stat
                    label="مقررات الخطة المنجزة"
                    value="—"
                    hint={otherEdition ? "سجلك على إصدار خطة آخر؛ النسبة لا تنطبق" : "لا تنطبق على سجل خريج"}
                  />
                ) : (
                  <Stat
                    label="مقررات الخطة المنجزة"
                    value={`${run.audit.percent_required_done}%`}
                    hint={
                      run.equivalences?.counts.total
                        ? `${run.audit.done_hours} من ${run.audit.required_hours} ساعة، منها ${run.equivalences.counts.total} مقرر بالمعادلة`
                        : `${run.audit.done_hours} من ${run.audit.required_hours} ساعة`
                    }
                  />
                )}
                <Stat label="درجة الثقة" value={CONFIDENCE_LABEL[run.confidence.level]} hint="حسب اكتمال البيانات" />
              </div>
              {planOk ? (
                <div className="rounded-card bg-info-soft border border-info-line p-4 text-small leading-7">
                  <p className="font-bold">
                    المسار المقترح: {STRATEGY_LABEL[run.recommended_strategy]} — تخرج محسوب{" "}
                    {run.scenarios[run.recommended_strategy].graduation_label ?? "غير محدد"}
                  </p>
                  <p className="text-ink-muted">{run.strategy_reason}</p>
                  <p className="text-caption text-ink-muted mt-1">
                    {run.load.basis}. الموعد ممكن رياضياً وفق الخطة المنشورة وليس مؤكداً للتسجيل.
                  </p>
                </div>
              ) : graduated ? (
                <div role="status" className="rounded-card border border-success-line bg-success-soft p-4 text-small leading-7 flex gap-3">
                  <GraduationCap className="w-5 h-5 mt-1 shrink-0 text-success-ink" aria-hidden />
                  <div>
                    <p className="font-bold">{run.withheld_reason}</p>
                    {run.record_status?.reasons.map((r) => (
                      <p key={r} className="text-caption text-ink-muted">{r}</p>
                    ))}
                  </div>
                </div>
              ) : (
                <p role="alert" className="rounded-card border border-danger-line bg-danger-soft p-4 text-small leading-7 font-bold">
                  {run.withheld_reason}
                </p>
              )}
              {run.record_status?.status === "between_terms" && (
                <p className="text-caption text-ink-muted leading-6">
                  سجلك مرصود بالكامل ولا توجد مقررات مسجلة حالياً، فنخطط لك من الفصل القادم.
                  {run.record_status.reasons.length > 0 && ` ${run.record_status.reasons.join(" ")}`}
                </p>
              )}
              <FitAlert run={run} />
              <EquivalenceList run={run} />
              <StandingCard run={run} />
              {run.summary && (
                <details className="text-small">
                  <summary className="focus-ring cursor-pointer rounded-control py-1 font-bold">ليش هذا المسار؟</summary>
                  <dl className="mt-2 space-y-2 leading-7">
                    <dt className="font-bold">السبب</dt>
                    <dd>{run.summary.why.join(" ")}</dd>
                    <dt className="font-bold">لو اخترت غيره</dt>
                    <dd>{run.summary.alternatives.join(" ")}</dd>
                    <dt className="font-bold">الأثر على معدلك وتخرجك</dt>
                    <dd>{run.summary.effect.join(" ")}</dd>
                    <dt className="font-bold">اللي مو مؤكد</dt>
                    <dd>{run.summary.uncertain.join(" ")}</dd>
                  </dl>
                </details>
              )}
            </Card>
                  ),
                },
                { value: "next", label: "الفصل القادم", content: planOk ? <NextTermPanel run={run} /> : <Withheld text={run.withheld_reason} /> },
                { value: "paths", label: "مسارات التخرج", content: planOk ? <ScenariosPanel run={run} /> : <Withheld text={run.withheld_reason} /> },
                { value: "risks", label: "المخاطر والبيانات", content: <RisksPanel run={run} /> },
                { value: "check", label: "فحص جدول", content: <ScheduleChecker /> },
                { value: "majors", label: "مقارنة التخصصات", content: <MajorsCompare interests={settings.interests ?? []} /> },
                {
                  value: "instructors",
                  label: "المحاضرون",
                  content: (
                    <InstructorsPanel
                      programId={run.program.id}
                      suggested={run.next_term.courses.filter((c) => !c.code.startsWith("ELECTIVE")).map((c) => c.code)}
                    />
                  ),
                },
                { value: "ask", label: "اسأل المرشد", content: <AskAdvisor runId={run.run_id} /> },
              ]}
            />
            <p className="text-caption text-ink-muted leading-6">
              فطن يساعدك على القرار ولا يسجّل عنك ولا يعدّل سجلك الرسمي. اعتمد التسجيل النهائي من نظام الجامعة وبعد مراجعة مرشدك الأكاديمي.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

function Withheld({ text }: { text?: string | null }) {
  return <p className="text-small leading-7 text-ink-muted">{text ?? "لا نستطيع اقتراح خطة لسجلك."}</p>;
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="space-y-1">
      <p className="text-caption text-ink-muted">{label}</p>
      <p className="text-subheading font-bold leading-tight">{value}</p>
      <p className="text-caption text-ink-muted">{hint}</p>
    </div>
  );
}
