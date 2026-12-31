"use client";

/**
 * What the advisor says, in the order a student needs it:
 *   1. the decision: these courses, the one that matters most first, one
 *      reason each; everything else about a course is behind its row;
 *   2. the road to graduation: the three paths as three lines to compare;
 *   3. what to watch.
 * All of it is the server's run; nothing is computed here but wording.
 */
import { useState } from "react";
import { AlertTriangle, ChevronDown, Flag } from "lucide-react";
import { Button } from "@/components/ds/button";
import { ElectiveOptionsList } from "@/components/advisor/evidence";
import { STRATEGY_HINT, STRATEGY_LABEL, delayLabel, isFlexible, oneReason, tagLabel, type AdvisorRun, type CourseAdvice, type Strategy } from "@/lib/advisor";
import { count } from "@/lib/format-date";
import { cn } from "@/lib/utils";

const CARD = "rounded-card border border-line bg-surface shadow-card";
const hours = (n: number) => (n === 0 ? "بدون ساعات" : count(n, "ساعة", "ساعات", "ساعتين"));

export function Decision({ run, onCheck }: { run: AdvisorRun; onCheck: () => void }) {
  const nt = run.next_term;
  if (!nt.courses.length) {
    return <p className={cn(CARD, "p-5 text-small leading-7 text-ink-muted")}>ما فيه مقرر نقترحه الآن. السبب في «الأدلة واللي ما نعرفه» تحت: متطلب ما اكتمل، أو بيانات ناقصة.</p>;
  }
  const loose = nt.courses.filter(isFlexible).length;
  return (
    <section aria-labelledby="decision-title" className={cn(CARD, "overflow-hidden")}>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 px-5 pt-5 sm:px-6 sm:pt-6">
        <h2 id="decision-title" className="text-title font-bold">سجّل في {nt.label}</h2>
        <p className="text-small text-ink-muted">
          <b className="nums text-heading text-ink">{nt.credits}</b> ساعة في {count(nt.courses.length, "مقرر", "مقررات", "مقررين")}
        </p>
      </header>
      <ol data-fennec="advisor-courses" className="mt-4 border-t border-line">
        {nt.courses.map((c, i) => (
          <CourseRow key={c.code} course={c} rank={i + 1} />
        ))}
      </ol>
      <div className="space-y-3 border-t border-line bg-surface-sunken px-5 py-4 sm:px-6">
        {loose > 0 && (
          <p className="text-small leading-7">
            {loose === nt.courses.length ? "كلها مرنة" : "اللي عليها «مرنة»"}: لو ما لقيت شعبة، تأجيلها فصلًا ما يغيّر موعد تخرجك المحسوب.
          </p>
        )}
        {nt.warnings.filter((w) => w !== run.prep_year?.notice).map((w) => (
          <p key={w} role="alert" className="flex gap-2 text-small leading-7 text-warning-ink">
            <AlertTriangle className="mt-1.5 size-4 shrink-0" aria-hidden />
            {w}
          </p>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onCheck}>عندك جدول؟ افحصه قبل ما تسجّل</Button>
        </div>
        {(run.summary?.next_steps.length ?? 0) > 0 && (
          <details className="text-small">
            <summary className="focus-ring w-fit cursor-pointer rounded-control py-1 font-semibold">قبل ما تعتمد التسجيل</summary>
            <ul className="mt-1 list-disc space-y-1 ps-5 leading-7 text-ink-muted">
              {run.summary!.next_steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        )}
        {nt.alternatives.length > 0 && (
          <details className="text-small">
            <summary className="focus-ring w-fit cursor-pointer rounded-control py-1 font-semibold">مقررات ثانية تقدر تسجّلها ({nt.alternatives.length})</summary>
            <ul className="mt-2 divide-y divide-line">
              {nt.alternatives.map((a) => (
                <li key={a.code} className="py-2 leading-7">
                  <b>{a.name}</b> <span className="text-caption text-ink-muted"><bdi dir="ltr">{a.code}</bdi> · {hours(a.credits)}</span>
                  <p className="text-ink-muted">{a.why_not_now}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
        <ElectiveOptionsList run={run} />
      </div>
    </section>
  );
}

function CourseRow({ course: c, rank }: { course: CourseAdvice; rank: number }) {
  const first = rank === 1;
  const delay = delayLabel(c.delay_cost_terms);
  return (
    <li className="border-b border-line last:border-b-0">
      <details className="group">
        <summary className={cn("focus-ring flex cursor-pointer list-none items-center gap-4 px-5 hover:bg-surface-sunken sm:px-6 [&::-webkit-details-marker]:hidden", first ? "bg-info-soft py-5" : "py-3.5")}>
          <span className={cn("nums flex shrink-0 items-center justify-center rounded-full font-bold", first ? "size-11 bg-brand text-subheading text-on-brand" : "size-8 border border-line-strong text-small text-ink-muted")} aria-hidden>
            {rank}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("block font-bold", first ? "text-subheading" : "text-body")}>{c.name}</span>
            <span className={cn("block text-small", first ? "text-info-ink" : "text-ink-muted")}>{oneReason(c)}</span>
          </span>
          <span className="shrink-0 text-end text-caption text-ink-muted">
            <bdi dir="ltr" className="block">{c.code}</bdi>
            {hours(c.credits)}
          </span>
          <ChevronDown className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </summary>
        <div className="space-y-3 px-5 pt-1 pb-4 sm:ps-21 sm:pe-6">
          <ul className="list-disc space-y-1 ps-5 text-small leading-7">
            {c.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="text-caption leading-6 text-ink-muted">{[...c.tags.map(tagLabel), delay].filter(Boolean).join(" · ")}</p>
          {c.workload_evidence && (
            <p className="text-caption leading-6 text-ink-muted">
              الصعوبة {c.workload_evidence.averages.difficulty ?? "؟"}/5، العبء {c.workload_evidence.averages.workload ?? "؟"}/5 من {count(c.workload_evidence.count, "تقييم", "تقييمات", "تقييمين")}. {c.workload_evidence.note}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

/** What the next term does to the GPA: press an average, see the number. */
export function WhatIf({ run }: { run: AdvisorRun }) {
  const what = run.gpa_what_if;
  const [pick, setPick] = useState(() => (what.available ? (what.rows.find((r) => r.term_average === "B")?.term_average ?? what.rows[0]?.term_average) : undefined));
  if (!what.available) return null;
  const row = what.rows.find((r) => r.term_average === pick) ?? what.rows[0];
  if (!row) return null;
  const diff = row.resulting_gpa - what.current_gpa;
  return (
    <section aria-labelledby="whatif-title" className={cn(CARD, "flex flex-col gap-4 p-5")}>
      <h2 id="whatif-title" className="text-heading font-bold">لو كان متوسطك الفصل الجاي…</h2>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="متوسطك في الفصل القادم">
        {what.rows.map((r) => (
          <Button key={r.term_average} variant="bare" role="radio" aria-checked={r === row} onClick={() => setPick(r.term_average)} dir="ltr" className={cn("focus-ring h-10 min-w-10 rounded-control border px-2 text-small font-bold", r === row ? "border-brand bg-brand text-on-brand" : "border-line-strong hover:bg-surface-sunken")}>
            {r.term_average}
          </Button>
        ))}
      </div>
      <p className="flex items-baseline gap-3" role="status">
        <span className="nums text-display font-bold">{row.resulting_gpa.toFixed(2)}</span>
        <span className={cn("nums text-small font-bold", diff >= 0 ? "text-success-ink" : "text-danger-ink")} dir="ltr">
          {diff >= 0 ? "+" : "−"}{Math.abs(diff).toFixed(2)}
        </span>
        <span className="text-small text-ink-muted">بدل {what.current_gpa.toFixed(2)}</span>
      </p>
      <p className="text-caption leading-6 text-ink-muted">{what.note}</p>
    </section>
  );
}

const ORDER: Strategy[] = ["fastest", "balanced", "recovery"];
/** Terms shown before «باقي الطريق». */
const NEAR = 3;

/** The three paths as lines of terms, then the one chosen, term by term. */
export function Road({ run }: { run: AdvisorRun }) {
  const [open, setOpen] = useState<Strategy>(run.recommended_strategy);
  const s = run.scenarios[open];
  const most = Math.max(...ORDER.map((k) => run.scenarios[k].terms.length), 1);
  const lead = run.audit;
  // said once above: a term repeats only what is its own
  const said = new Set([...run.next_term.warnings, run.prep_year?.notice]);
  return (
    <section data-fennec="advisor-road" aria-labelledby="road-title" className={cn(CARD, "space-y-5 p-5 sm:p-6")}>
      <header className="space-y-1">
        <h2 id="road-title" className="text-title font-bold">طريقك للتخرج</h2>
        <p className="text-small text-ink-muted">
          خلّصت {lead.done_hours} من {lead.required_hours} ساعة. قارن المسارات، واضغط واحد تشوف فصوله.
        </p>
      </header>
      <div className="grid gap-2" role="radiogroup" aria-label="مسارات التخرج">
        {ORDER.map((k) => {
          const sc = run.scenarios[k];
          const active = k === open;
          return (
            <Button key={k} variant="bare" type="button" role="radio" aria-checked={active} onClick={() => setOpen(k)} className={cn("focus-ring grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-card border px-4 py-3 text-start transition-colors sm:grid-cols-[11rem_1fr_9rem]", active ? "border-brand bg-info-soft" : "border-line hover:bg-surface-sunken")}>
              <span className="font-bold">
                {STRATEGY_LABEL[k]}
                {k === run.recommended_strategy && <span className="ms-2 rounded-full bg-brand px-2 py-0.5 text-caption text-on-brand">المقترح لك</span>}
              </span>
              <span className="order-last col-span-2 flex items-center gap-1 sm:order-none sm:col-span-1" aria-hidden>
                <span className="flex h-3 flex-1 gap-1">
                  {Array.from({ length: most }, (_, i) => (
                    <span key={i} className={cn("flex-1 rounded-full", i >= sc.terms.length ? "bg-transparent" : active ? "bg-brand" : "bg-line-strong", sc.terms[i]?.summer && "opacity-50")} />
                  ))}
                </span>
              </span>
              <span className="text-end text-small">
                {sc.complete ? (
                  <>
                    <b className="block">{sc.graduation_label}</b>
                    <span className="text-caption text-ink-muted">{count(sc.terms_needed, "فصل", "فصول", "فصلين")}، حتى {hours(sc.load_cap)}</span>
                  </>
                ) : (
                  "ما اكتمل ضمن المدة"
                )}
              </span>
            </Button>
          );
        })}
      </div>
      <p className="text-small leading-7 text-ink-muted">
        {STRATEGY_HINT[open]}
        {open === run.recommended_strategy && ` ${run.strategy_reason}`}
      </p>
      {s.target && (
        <p role="status" className={cn("rounded-card border px-4 py-3 text-small leading-7", s.target.verdict === "feasible" ? "border-success-line bg-success-soft text-success-ink" : s.target.verdict === "impossible" ? "border-danger-line bg-danger-soft text-danger-ink" : "border-warning-line bg-warning-soft text-warning-ink")}>
          <b>هدفك ({s.target.target_label}):</b> {s.target.message}
        </p>
      )}
      <ol className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
        {s.terms.slice(0, NEAR).map((t) => (
          <Term key={t.term} term={t} said={said} />
        ))}
      </ol>
      {s.terms.length > NEAR && (
        <details key={open} className="text-small">
          <summary className="focus-ring w-fit cursor-pointer rounded-control py-1 font-semibold">باقي الطريق ({count(s.terms.length - NEAR, "فصل", "فصول", "فصلين")})</summary>
          <ol className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-3">
            {s.terms.slice(NEAR).map((t) => (
              <Term key={t.term} term={t} said={said} />
            ))}
          </ol>
          {s.complete && (
            <p className="mt-4 flex items-center gap-2 font-bold text-info-ink">
              <Flag className="size-4" aria-hidden /> وتتخرج بإذن الله في {s.graduation_label}
            </p>
          )}
        </details>
      )}
      {s.unscheduled.length > 0 && (
        <div className="rounded-card border border-danger-line bg-danger-soft p-3 text-small">
          <p className="mb-1 font-bold">ما لقينا له فصلًا:</p>
          <ul className="list-disc ps-5">
            {s.unscheduled.map((u) => (
              <li key={u.code}>
                <span dir="ltr">{u.code}</span>: {u.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="text-small">
        <summary className="focus-ring w-fit cursor-pointer rounded-control py-1 font-semibold">افتراضات هذا المسار</summary>
        <ul className="mt-2 list-disc space-y-1 ps-5 leading-7 text-ink-muted">
          <li>{run.load.basis}. الموعد ممكن رياضياً وفق الخطة المنشورة وليس مؤكداً للتسجيل.</li>
          {s.lower_bound.earliest_label && (
            <li>
              أبكر تخرج ممكن رياضياً: {s.lower_bound.earliest_label} ({s.lower_bound.by === "chain" ? "تحدّه سلسلة المتطلبات" : "تحدّه الساعات المتبقية والعبء"}).
            </li>
          )}
          {s.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Term({ term: t, said }: { term: AdvisorRun["scenarios"]["fastest"]["terms"][number]; said: Set<string | null | undefined> }) {
  return (
    <li className="min-w-0 border-t-2 border-brand pt-3">
      <p className="flex items-baseline justify-between gap-2">
        <b>{t.label}</b>
        <span className="text-caption text-ink-muted">{t.summer ? "صيفي، " : ""}{hours(t.credits)}</span>
      </p>
      <ul className="mt-2 space-y-1.5 text-small">
        {t.courses.map((c, i) => (
          <li key={`${c.code}-${i}`} className={cn("flex items-baseline justify-between gap-2", c.kind === "elective" && "text-ink-muted")}>
            <span className="min-w-0 truncate" title={c.name}>
              {c.kind === "elective" ? "مقرر اختياري" : c.name}
              {c.tags.includes("repeat") && <span className="ms-1.5 text-caption text-danger-ink">إعادة</span>}
            </span>
            <bdi dir="ltr" className="shrink-0 text-caption text-ink-muted">{c.kind === "elective" ? c.credits : c.code}</bdi>
          </li>
        ))}
      </ul>
      {t.warnings.filter((w) => !said.has(w)).map((w) => (
        <p key={w} className="mt-1 text-caption text-warning-ink">{w}</p>
      ))}
    </li>
  );
}

const LEVEL = { high: "bg-danger-ink", medium: "bg-warning-ink", low: "bg-line-strong" } as const;
const LEVEL_NAME = { high: "خطر مرتفع", medium: "خطر متوسط", low: "خطر منخفض" } as const;

/** What could go wrong, the worst first: one line each, its evidence behind it. */
export function Watch({ run }: { run: AdvisorRun }) {
  const order = ["high", "medium", "low"];
  const risks = [...run.risks].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
  return (
    <section aria-labelledby="watch-title" className={cn(CARD, "p-5")}>
      <h2 id="watch-title" className="text-heading font-bold">انتبه لها</h2>
      {risks.length === 0 ? (
        <p className="mt-3 text-small text-ink-muted">ما فيه شي يقلق في بياناتك الحين.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {risks.map((r) => (
            <li key={r.kind + r.message} className="flex gap-3 py-3 text-small first:pt-0 last:pb-0">
              <span className={cn("mt-2 size-2.5 shrink-0 rounded-full", LEVEL[r.severity])} aria-hidden />
              <div className="min-w-0">
                <p className="leading-7">{r.message}</p>
                <p className="text-caption text-ink-muted">
                  {LEVEL_NAME[r.severity]}، {r.basis === "fact" ? "حقيقة من سجلك" : "تقدير وليس يقيناً"}
                </p>
                {r.evidence.length > 0 && (
                  <details className="text-caption text-ink-muted">
                    <summary className="focus-ring w-fit cursor-pointer rounded-control py-1">من وين عرفنا؟</summary>
                    <p className="leading-6" dir="auto">{r.evidence.join(" · ")}</p>
                  </details>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
