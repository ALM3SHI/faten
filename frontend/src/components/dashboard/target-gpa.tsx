"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ds/button";
import { Input } from "@/components/ui/input";
import { bestOf, verdictOn, type Standing } from "@/lib/reach";
import { cn } from "@/lib/utils";
import { useProfileStore } from "@/store/profileStore";

/**
 * The target, changed in place. It says what a number would take while it is
 * being typed, and does not take one above the ceiling (A+ in every plan hour
 * left).
 */
export function TargetForm({ standing, target }: { standing: Standing; target: number }) {
  const setGoals = useProfileStore((s) => s.setGoals);
  const best = bestOf(standing);
  const [draft, setDraft] = useState(target > 0 ? target.toFixed(2) : "");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the chat can change the target while this is open
    setDraft(target > 0 ? target.toFixed(2) : "");
  }, [target]);

  const wanted = Math.round(Number.parseFloat(draft) * 100) / 100;
  const typed = Number.isFinite(wanted) && wanted > 0;
  const over = typed && wanted > best;
  const ok = typed && !over && wanted !== target;
  const v = typed && !over ? verdictOn(standing, wanted) : null;
  const says = over
    ? `أعلى معدل تقدر توصله ${best.toFixed(2)}، لو كل اللي باقي لك \u2066A+\u2069.`
    : v?.kind === "reach"
      ? `يحتاج متوسط ${v.need.toFixed(2)} في الساعات الباقية.`
      : v?.kind === "there"
        ? v.keep !== null ? `أنت فوقه. يكفيك متوسط ${v.keep.toFixed(2)} وتحافظ عليه.` : "أنت فوقه، ومحفوظ لك لين تتخرج."
        : v?.kind === "noPlan"
          ? "أضف ساعات خطتك ونحسب لك وش يحتاج."
          : "";

  return (
    <form
      className="space-y-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        setGoals({ targetGpa: wanted });
        setSaved(true);
      }}
    >
      <label htmlFor="target-gpa-input" className="flex items-baseline justify-between gap-2 text-small">
        <span className="font-bold">المعدل المستهدف</span>
        <span className="text-ink-muted">الحد الأقصى الممكن: <span className="nums">{best.toFixed(2)}</span></span>
      </label>
      <div className="flex items-center gap-2">
        <Input id="target-gpa-input" type="number" inputMode="decimal" min={0} max={best} step={0.05} value={draft} aria-invalid={over || undefined} aria-describedby="target-gpa-says" placeholder={best.toFixed(2)} onChange={(e) => { setDraft(e.target.value); setSaved(false); }} className="nums h-11 flex-1 rounded-control text-subheading font-bold" />
        <Button type="submit" variant="primary" disabled={!ok}>حفظ</Button>
      </div>
      <p id="target-gpa-says" role="status" className={cn("min-h-6 text-small", over ? "text-warning-ink" : saved ? "text-success-ink" : "text-ink-muted")}>
        {saved && wanted === target ? `صار هدفك ${target.toFixed(2)}. ${says}` : says}
      </p>
    </form>
  );
}
