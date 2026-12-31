"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ds/button";
import Link from "next/link";
import { FennecFigure } from "@/components/fennec/figure";
import { reportError } from "@/lib/error-reporter";
import { isMissingPart, readAgain } from "@/lib/missing-part";

/** Shown instead of a blank screen when a page crashes while rendering. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    console.error("[Faten] page error:", error);
    // an old tab after a new version: the page is read again by itself, once
    if (readAgain(error)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only after that is ruled out
    setShown(true);
    reportError(error);
  }, [error]);
  const missing = isMissingPart(error);
  const offline = missing && typeof navigator !== "undefined" && !navigator.onLine;
  if (!shown) return <main className="grid min-h-screen place-items-center bg-surface px-4 text-ink-muted" role="status">نفتح لك آخر نسخة…</main>;

  return (
    <main className="min-h-screen bg-surface text-ink flex items-center justify-center px-4" dir="rtl">
      <div className="max-w-md text-center space-y-5">
        <FennecFigure mood="worried" className="mx-auto" />
        <h1 className="text-title font-bold">{offline ? "أنت غير متصل" : "صار خطأ غير متوقع"}</h1>
        <p className="text-ink-muted leading-relaxed">
          {offline ? "هالصفحة ما انحفظت على جهازك. افتحها إذا رجع النت." : "ما قدرنا نعرض هالصفحة. بياناتك محفوظة. جرّب مرة ثانية، وإذا تكرر الخطأ ارجع لصفحة «اليوم»."}
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <Button variant="bare"
            type="button"
            onClick={missing ? () => window.location.reload() : reset}
            className="px-5 h-11 inline-flex items-center key rounded-control border border-transparent bg-brand text-on-brand font-bold hover:bg-brand-hover"
          >
            حاول مرة ثانية
          </Button>
          <Link href="/dashboard" className="px-5 h-11 inline-flex items-center rounded-control border border-line font-bold hover:bg-surface-sunken">
            افتح «اليوم»
          </Link>
        </div>
      </div>
    </main>
  );
}
