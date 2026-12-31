"use client";

/**
 * «سماء يومك» — the top of «اليوم»: what this moment is and what to do in it,
 * under a sky that is really the one outside. The sun is where it is between
 * sunrise and maghrib in Makkah, and after it the moon. It is a picture of the
 * hour, not something to press.
 */
import { useEffect, type CSSProperties } from "react";
import { FennecHome } from "@/components/fennec/home";
import { MomentBody } from "@/components/dashboard/today-view";
import { formatMinutes, type AgendaInput } from "@/lib/agenda";
import { useLook } from "@/lib/look";
import { daylightOf } from "@/lib/prayer-times";
import { STARS, lightAt, paintedMinute, skyAt } from "@/lib/sky";
import type { Moment } from "@/lib/today";
import { cn } from "@/lib/utils";
import css from "./day-sky.module.css";

export function DaySky({ now, moment, input, dayOff }: { now: Date; moment: Moment; input: AgendaInput; dayOff: boolean }) {
  const look = useLook((s) => s.look);
  const sync = useLook((s) => s.sync);
  useEffect(sync, [sync]);
  const minute = now.getHours() * 60 + now.getMinutes();
  const light = daylightOf(now);
  const { moon, way } = lightAt(minute, light);
  const ends = moon ? [["المغرب", light.maghrib], ["الشروق", light.sunrise]] as const : [["الشروق", light.sunrise], ["المغرب", light.maghrib]] as const;

  return (
    <section data-stage aria-labelledby="next-title" className={cn(css.sky, "rounded-dialog shadow-card")} style={{ ...skyAt(paintedMinute(minute, light), look), "--way": way } as CSSProperties}>
      <svg className={css.stars} viewBox="0 0 1000 300" preserveAspectRatio="xMidYMin slice" aria-hidden>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
        ))}
      </svg>

      <div className={css.words}>
        <MomentBody moment={moment} now={now} input={input} dayOff={dayOff} />
      </div>

      <div className={css.ground} aria-hidden>
        <div className={css.arc}>
          <svg className={css.path} viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M96 100Q50 -100 4 100" />
          </svg>
          <i className={css.sun} data-moon={moon ? "" : undefined} />
        </div>
        {/* the land is painted (public/look): the sun comes up from behind it, and after dark its lamps are lit */}
        <div className={css.land} />
        {moon && <i className={css.lamps} />}
        {ends.map(([name, at], i) => (
          <span key={name} className={cn(css.end, "nums")} data-end={i}>
            {name} {formatMinutes(at)}
          </span>
        ))}
        <div className="sadu absolute inset-x-0 bottom-0 z-[5]" />
        {/* فطن lives here */}
        <FennecHome from={0.4} to={0.58} className={css.floor} />
      </div>
    </section>
  );
}
