"use client";

import { Button } from "@/components/ds/button";
import { cn } from "@/lib/utils";
import { useCompanion, type CompanionMode } from "@/store/companionStore";
import { feel } from "@/store/fennecStore";

const MODES: { id: CompanionMode; label: string; text: string }[] = [
  { id: "on", label: "معك دايم", text: "يتجول في الصفحات، ويدلّك على اللي يفيدك." },
  { id: "musts", label: "للمهم بس", text: "يطلع لو محاضرتك قربت، أو اختبارك بكرة، أو غيابك وصل الحد." },
  { id: "off", label: "مرتاح", text: "ما يطلع لك، ورسوماته تبقى في الصفحات." },
];

/** How much of فطن the student wants. */
export function CompanionCard() {
  const mode = useCompanion((s) => s.mode);
  const setMode = useCompanion((s) => s.setMode);
  return (
    <section aria-labelledby="companion-title" className="rounded-card border border-line bg-surface p-6 shadow-card md:p-7">
      <h2 id="companion-title" className="text-subheading font-bold">فطن معك في الصفحات</h2>
      <p className="mt-1 text-small text-ink-muted">إذا زاحمك، امسكه وارمه برا الشاشة، ويغيب لين بكرة.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3" role="group" aria-labelledby="companion-title">
        {MODES.map((m) => (
          <Button
            key={m.id}
            variant="bare"
            aria-pressed={mode === m.id}
            onClick={() => {
              setMode(m.id);
              if (m.id === "on") feel("happy", { ms: 1600 });
            }}
            className={cn("rounded-control border p-4 text-start transition-colors", mode === m.id ? "border-brand bg-info-soft" : "border-line hover:bg-surface-sunken")}
          >
            <span className="block font-bold">{m.label}</span>
            <span className="mt-1 block text-small text-ink-muted">{m.text}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}
