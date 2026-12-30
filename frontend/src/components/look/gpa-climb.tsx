"use client";

import type { CSSProperties, ReactNode } from "react";
import { Fennec } from "@/components/fennec/fennec";
import { Scene } from "@/components/look/scene";
import { climbed, onPath } from "@/lib/climb";
import { useLook } from "@/lib/look";
import { cn } from "@/lib/utils";
import css from "./scene.module.css";

/**
 * The GPA as a climb: the flag is the target, and فطن stands as far up the path
 * as the student is. Beside him the numbers say the same, so nothing depends
 * on the picture.
 */
export function GpaClimb({ gpa, target, label = "معدلك", children, className }: { gpa: number; target: number; label?: string; children?: ReactNode; className?: string }) {
  const look = useLook((s) => s.look);
  const k = climbed(gpa, target);
  const { x, y, walked } = onPath(k, look);
  const there = target > 0 && gpa >= target;
  const left = target - gpa;

  return (
    <Scene
      minute={there ? 1040 : 560}
      band
      className={cn("rounded-dialog shadow-card [--land-min:46rem]", children ? "min-h-[31rem] sm:min-h-[27rem]" : "min-h-[25rem]", className)}
      land={
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={css.trail} aria-hidden>
            <path d={walked} />
          </svg>
          {gpa > 0 && (
            <span className={css.climber} style={{ "--x": `${x}%`, "--y": `${y}%` } as CSSProperties} aria-hidden>
              <Fennec mood={there ? "proud" : k > 0.8 ? "happy" : "neutral"} className="w-full" />
            </span>
          )}
          {target > 0 && (
            <span className={cn(css.goal, "nums rounded-full bg-white px-2.5 py-0.5 text-small font-bold text-[#17152b] shadow-card")} aria-hidden>
              {target.toFixed(2)}
            </span>
          )}
        </>
      }
    >
      <div className="relative max-w-xs p-5 sm:p-7">
        <p className="text-small font-semibold">{label}</p>
        <p className="nums w-fit text-figure font-extrabold" dir="ltr">
          {gpa > 0 ? gpa.toFixed(2) : "—"}
        </p>
        <p className="mt-2 text-body font-semibold">
          {target <= 0
            ? "حدّد هدفك، ويصير له راية على القمة."
            : gpa <= 0
              ? `هدفك ${target.toFixed(2)} على القمة.`
              : there
                ? "وصلت هدفك! وش القمة الجاية؟"
                : `باقي ${left.toFixed(2)} على هدفك ${target.toFixed(2)}.`}
        </p>
        {children && <div className="mt-4">{children}</div>}
      </div>
    </Scene>
  );
}
