"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import { useLook } from "@/lib/look";
import { STARS, skyAt } from "@/lib/sky";
import { cn } from "@/lib/utils";
import css from "./scene.module.css";

/** Sky and land at `minute` of the day. `land` is drawn in the land's own box, whose percentages are the picture's. */
export function Scene({
  minute,
  sun,
  land,
  band = false,
  mirror = false,
  className,
  children,
}: {
  minute: number;
  /** Where the sun or moon stands, 0 to 1 from right to left; none by default. */
  sun?: number;
  land?: ReactNode;
  /** The desert look's Sadu band along the bottom. */
  band?: boolean;
  /** The land seen from the other side: its peak on the left. */
  mirror?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const look = useLook((s) => s.look);
  const sync = useLook((s) => s.sync);
  useEffect(sync, [sync]);
  const moon = minute >= 18 * 60 + 30 || minute < 5 * 60 + 40;
  const at = sun === undefined ? {} : { "--sun-x": `${94 - 88 * sun}%`, "--sun-y": `${62 - 46 * 4 * sun * (1 - sun)}%` };
  return (
    <div className={cn(css.scene, className)} data-band={band ? "" : undefined} data-mirror={mirror ? "" : undefined} style={{ ...skyAt(minute, look), ...at } as CSSProperties}>
      <svg className={css.stars} viewBox="0 0 1000 300" preserveAspectRatio="xMidYMin slice" aria-hidden>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
        ))}
      </svg>
      {sun !== undefined && <i className={css.sun} data-moon={moon ? "" : undefined} aria-hidden />}
      <div className={cn(css.land, css.painted)} aria-hidden />
      {/* a second box over the land, so what stands on it is not dimmed with it at night */}
      {land && <div className={cn(css.land, "!z-0 ![background:none] ![filter:none]")}>{land}</div>}
      {band && <div className="sadu absolute inset-x-0 bottom-0" aria-hidden />}
      {children}
    </div>
  );
}
