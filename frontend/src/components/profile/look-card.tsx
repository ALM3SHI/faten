"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import { Fennec } from "@/components/fennec/fennec";
import { Button } from "@/components/ds/button";
import { LOOKS, useLook } from "@/lib/look";
import { cn } from "@/lib/utils";
import { feel } from "@/store/fennecStore";

/** Choose the site's look. Each option is drawn in its own colours, with فطن wearing them. */
export function LookCard() {
  const look = useLook((s) => s.look);
  const choose = useLook((s) => s.choose);
  const sync = useLook((s) => s.sync);
  useEffect(sync, [sync]);

  return (
    <section aria-labelledby="look-title" className="rounded-card border border-line bg-surface p-6 shadow-card md:p-7">
      <h2 id="look-title" className="text-subheading font-bold">شكل الموقع</h2>
      <p className="mt-1 text-caption text-ink-muted">يغيّر الألوان والسماء وفطن نفسه في كل الصفحات، على هذا الجهاز.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2" role="group" aria-labelledby="look-title">
        {LOOKS.map((l) => {
          const on = look === l.id;
          return (
            <Button
              key={l.id}
              variant="bare"
              aria-pressed={on}
              onClick={(e) => {
                choose(l.id, { x: e.clientX, y: e.clientY });
                feel("proud", { ms: 1600 });
              }}
              className={cn("overflow-hidden rounded-card border-2 text-start motion-fast transition-colors", on ? "border-brand" : "border-line hover:border-line-strong")}
            >
              <span data-swatch={l.id} className="look-swatch relative flex h-28 items-end justify-center overflow-hidden" aria-hidden>
                <Fennec mood={on ? "happy" : "neutral"} still className="-mb-4 size-28" />
              </span>
              <span className="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block font-bold">{l.name}</span>
                  <span className="block text-caption text-ink-muted">{l.text}</span>
                </span>
                {on && <Check className="size-5 shrink-0 text-info-ink" aria-hidden />}
              </span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}
