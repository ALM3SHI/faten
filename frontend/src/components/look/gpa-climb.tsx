"use client";

import type { ReactNode } from "react";
import { Climber } from "@/components/fennec/climber";
import { Scene } from "@/components/look/scene";
import { climbed } from "@/lib/climb";
import { cn } from "@/lib/utils";
import css from "./scene.module.css";

/**
 * The GPA as a climb: the flag is the target, and فطن stands as far up the path
 * as the student is. Beside him the numbers say the same, so nothing depends
 * on the picture.
 */
export function GpaClimb({ gpa, target, label = "معدلك", children, className }: { gpa: number; target: number; label?: string; children?: ReactNode; className?: string }) {
  const k = climbed(gpa, target);
  // until he is there the flag stays in sight over his head: he is big, and near the top he would hide it
  const there = target > 0 && gpa >= target;
  const left = target - gpa;

  return (
    <Scene
      minute={there ? 1040 : 560}
      band
      mirror
      className={cn("rounded-dialog shadow-card [--land-min:46rem]", children ? "min-h-[29rem] sm:min-h-[23rem]" : "min-h-[23rem] sm:min-h-[19rem]", className)}
      land={
        <>
          {gpa > 0 && <Climber k={there ? 1 : k * 0.8} there={there} />}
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
