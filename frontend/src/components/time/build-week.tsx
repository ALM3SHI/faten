"use client";

/** «وقتي» before there is a week: what it is built from, and the wait while it is. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ds/button";
import { cn } from "@/lib/utils";

const BUILD_STEPS = ["أقرأ جدولك ومواد الفصل…", "أبحث عن الفراغات بين محاضراتك…", "أوزّع الجلسات على وقت نشاطك…", "أتأكد إن ما فيه تعارض…"];

export function BuildPanel({
  hasGradedRecord,
  courseCount,
  hasSchedule,
  peak,
  focus,
  dayOff,
  onEditPrefs,
  onBuild,
}: {
  hasGradedRecord: boolean;
  courseCount: number;
  hasSchedule: boolean;
  peak: string;
  focus: number;
  dayOff: string | null;
  onEditPrefs: () => void;
  onBuild: () => void;
}) {
  if (courseCount === 0) {
    return (
      <section aria-labelledby="build-title" className="space-y-3 rounded-card bg-brand p-6 text-on-brand shadow-card md:p-8">
        <h2 id="build-title" className="text-heading font-bold">{hasGradedRecord ? "ما فيه مواد مسجّلة في سجلك الحين" : "نحتاج مواد فصلك عشان نبني خطتك"}</h2>
        <p className="max-w-xl text-body text-white/90">
          {hasGradedRecord
            ? "سجلك المرفوع مرصود بالكامل (بين فصلين أو بعد التخرج). بعد ما تسجّل مواد الفصل الجديد أضف جدولك."
            : "أضف جدولك، صورة أو بيدك. منه نعرف مواد الفصل ووقت فراغك، ونوزّع عليها جلسات المراجعة."}
        </p>
        <Link href="/schedule" prefetch={false} className="inline-flex h-11 items-center rounded-control bg-white px-5 font-semibold text-brand focus-ring">
          أضف جدولك
        </Link>
      </section>
    );
  }
  return (
    <section aria-labelledby="build-title" className="space-y-5 rounded-card bg-brand p-6 text-on-brand shadow-card md:p-8">
      <div className="space-y-1.5 max-w-xl">
        <h2 id="build-title" className="text-heading font-bold">ابنِ أسبوعك</h2>
        <p className="text-body text-white/90">نوزّع جلسات مراجعة على فراغات جدولك في وقت نشاطك، ونبعد عن محاضراتك ويوم راحتك.</p>
      </div>
      <ul className="space-y-2 text-small">
        <Check3 ok text={`${courseCount} ${courseCount === 1 ? "مادة" : courseCount <= 10 ? "مواد" : "مادة"} هذا الفصل`} />
        <Check3
          ok={hasSchedule}
          text={hasSchedule ? "جدول محاضراتك" : "ما أضفت جدولك. الخطة تنفع بدونه، بس أدق معه"}
          action={!hasSchedule ? { href: "/schedule", label: "أضفه" } : undefined}
        />
        <li className="flex items-center gap-2.5">
          <Check className="w-4 h-4 shrink-0" aria-hidden />
          <span>
            نشاطك {peak}، جلسات {focus} دقيقة{dayOff ? `، وراحتك يوم ${dayOff}` : ""}
          </span>
          <Button variant="bare" type="button" onClick={onEditPrefs} className="rounded-sm font-semibold underline decoration-white/50 underline-offset-4 focus-ring">
            غيّرها
          </Button>
        </li>
      </ul>
      <Button data-fennec="build-week" variant="bare" type="button" onClick={onBuild} className="h-12 rounded-control bg-white px-6 text-subheading font-bold text-brand hover:bg-white/90 focus-ring">
        ابنِ خطة الأسبوع
      </Button>
    </section>
  );
}

function Check3({ ok, text, action }: { ok: boolean; text: string; action?: { href: string; label: string } }) {
  return (
    <li className="flex items-center gap-2.5">
      {ok ? <Check className="w-4 h-4 shrink-0" aria-hidden /> : <span className="size-4 shrink-0 rounded-full border-2 border-white/60" aria-hidden />}
      <span className={ok ? "" : "text-white/90"}>{text}</span>
      {action && (
        <Link href={action.href} prefetch={false} className="rounded-sm font-semibold underline decoration-white/50 underline-offset-4 focus-ring">
          {action.label}
        </Link>
      )}
    </li>
  );
}

export function Building() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setStep((i) => Math.min(BUILD_STEPS.length - 1, i + 1)), 5000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <section aria-busy="true" className="space-y-4 rounded-card bg-brand p-6 text-on-brand shadow-card md:p-8">
      <h2 className="text-heading font-bold">أبني أسبوعك</h2>
      <ol className="space-y-2 text-small">
        {BUILD_STEPS.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-2.5 transition-opacity", i > step && "opacity-70")}>
            {i < step ? (
              <Check className="w-4 h-4 shrink-0" aria-hidden />
            ) : (
              <span className={cn("size-4 shrink-0 rounded-full border-2 border-white/70", i === step && "bg-white/40 motion-safe:animate-pulse")} aria-hidden />
            )}
            <span aria-live={i === step ? "polite" : undefined}>{s}</span>
          </li>
        ))}
      </ol>
      <p className="text-caption text-white/90">قد تاخذ حتى دقيقة.</p>
    </section>
  );
}
