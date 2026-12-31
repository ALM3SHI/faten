"use client";

import { cn } from "@/lib/utils";

/** A number in a dialog, in its own colour. */
export function DialogStat({
  label,
  value,
  accent,
  mono,
}: {
  label: string;
  value: string;
  accent: "emerald" | "sky" | "amber" | "rose" | "uqu" | "muted";
  mono?: boolean;
}) {
  const tone = {
    emerald:
      "bg-success-soft border-success-line text-success-ink",
    sky: "bg-info-soft border-info-line text-info-ink",
    amber:
      "bg-warning-soft border-warning-line text-warning-ink",
    rose: "bg-danger-soft border-danger-line text-danger-ink",
    uqu: "bg-info-soft border-info-line text-info-ink",
    muted: "bg-surface border-line text-ink",
  }[accent];
  return (
    <div className={cn("p-3 rounded-control border text-center", tone)}>
      <div className="text-caption font-bold uppercase tracking-wider opacity-80 mb-1">
        {label}
      </div>
      <div className={cn("text-heading font-bold", mono && "font-mono")}>{value}</div>
    </div>
  );
}
