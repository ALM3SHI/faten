"use client";

/**
 * «معدّلي»: how am I doing, and what is still open.
 *
 *   1. the picture (look/gpa-reach.tsx): hours passed, the GPA, what the
 *      target takes. The hours and the target open from it;
 *   2. what to register next, from the advisor;
 *   3. the terms, and what each did to the GPA;
 *   4. this week's study, quietly.
 *
 * Every sum is in lib/reach.ts, so the page needs no server to answer.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { Calculator, ChevronLeft, Upload } from "lucide-react";
import { buttonClass } from "@/components/ds/button";
import { GpaReach } from "@/components/look/gpa-reach";
import { PageIcon } from "@/components/look/page-icon";
import { AdvisorTeaser } from "@/components/record/advisor-teaser";
import { count } from "@/lib/format-date";
import type { TermPoint } from "@/lib/reach";
import { useStanding } from "@/lib/use-graduation";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { useSoon } from "@/lib/use-soon";

const MigrationBoundary = dynamic(() => import("@/components/dashboard/migration-boundary").then((m) => m.MigrationBoundary), { ssr: false });

/** Terms shown before the whole record. */
const RECENT = 4;

/** What the first presses here open. */
const SOON = [() => import("@/components/dashboard/graduation-card"), () => import("@/components/dashboard/target-gpa")];

export function RecordView() {
  useSoon(SOON);
  const hydrated = useHydrated();
  const target = useProfileStore((s) => s.goals.targetGpa) || 0;
  const completed = useTranscriptStore((s) => s.completedCourses);
  const current = useTranscriptStore((s) => s.currentCourses);
  const { standing, terms } = useStanding();

  const noRecord = hydrated && completed.length === 0 && current.length === 0;
  // saved before the app moved to the 4.00 scale: no sum on it is true
  const oldScale = standing.gpa > 4 || completed.some((c) => (c.gradePoints ?? 0) > 4);

  return (
    <div className="space-y-5">
      <h1 className="text-title font-extrabold">معدّلي</h1>

      {noRecord ? (
        <Link href="/transcript" prefetch={false} className="flex items-center gap-4 rounded-card border border-info-line bg-info-soft p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-card text-info-ink">
            <Upload className="size-5" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block font-bold">ارفع سجلك الأكاديمي</span>
            <span className="block text-small text-ink-muted">ملف PDF من البوابة، ونحسب منه معدلك وساعاتك وكم تحتاج لهدفك.</span>
          </span>
          <ChevronLeft className="size-4 text-info-ink" aria-hidden />
        </Link>
      ) : oldScale ? (
        <MigrationBoundary detail="في سجلك درجات أعلى من 4.00." />
      ) : (
        <>
          <GpaReach standing={standing} terms={terms} target={target}>
            <Link href="/gpa" prefetch={false} className={buttonClass({ variant: target > 0 && standing.plan !== null ? "picture" : "pictureQuiet" })}>
              <Calculator aria-hidden /> جرّب درجات هذا الفصل
            </Link>
          </GpaReach>
          <AdvisorTeaser />
          <Terms terms={terms} />
        </>
      )}
    </div>
  );
}

function Terms({ terms }: { terms: TermPoint[] }) {
  const recent = [...terms].reverse().slice(0, RECENT);
  return (
    <section aria-labelledby="terms-title" className="overflow-hidden rounded-card border border-line bg-surface">
      <h2 id="terms-title" className="px-4 pt-4 pb-1 text-heading font-bold">فصولك</h2>
      <ul className="divide-y divide-line">
        {recent.map((t) => (
          <li key={t.semester} className="flex items-center gap-4 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{t.label}</span>
              <span className="block text-small text-ink-muted">{count(t.hours, "ساعة", "ساعات", "ساعتين")}</span>
            </span>
            <span className="text-end">
              <span className="flex items-center justify-end gap-2">
                {/* the ring the picture hangs this term's own GPA with */}
                <span className="size-2.5 rounded-full border-2 border-ink-muted" aria-hidden />
                <b className="nums text-subheading">{t.gpa.toFixed(2)}</b>
              </span>
              <Change by={t.change} />
            </span>
          </li>
        ))}
        <li>
          <Link href="/transcript" prefetch={false} className="focus-ring flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-sunken">
            <PageIcon href="/transcript" />
            <span className="flex-1 text-small font-bold">{terms.length ? "السجل كامل، بكل موادك" : "السجل الأكاديمي"}</span>
            <ChevronLeft className="size-4 text-ink-muted" aria-hidden />
          </Link>
        </li>
      </ul>
    </section>
  );
}

function Change({ by }: { by: number | null }) {
  const size = Math.abs(by ?? 0).toFixed(2);
  const flat = by === null || size === "0.00";
  return (
    <span className={cn("block text-small", flat ? "text-ink-muted" : by > 0 ? "text-success-ink" : "text-danger-ink")}>
      {by === null ? "بداية معدلك" : flat ? "ما غيّر معدلك" : by > 0 ? <>رفع معدلك <span className="nums">{size}</span></> : <>نزّل معدلك <span className="nums">{size}</span></>}
    </span>
  );
}
