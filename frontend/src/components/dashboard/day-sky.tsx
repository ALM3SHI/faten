"use client";

/**
 * «سماء يومك» — the top of «اليوم». The sun stands where the time is, over the
 * student's own lectures, sessions and prayers; pull it along the day to see
 * what each hour holds. At rest it says what «التالي» always said, with the
 * same actions.
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { FennecPerch } from "@/components/fennec/perch";
import { Button } from "@/components/ds/button";
import { NextUpBody } from "@/components/dashboard/today-view";
import { buildAgenda, formatMinutes, nextUp, type AgendaItem, type NextUp } from "@/lib/agenda";
import { useLook } from "@/lib/look";
import { STARS, skyAt } from "@/lib/sky";
import { prayerTimesFor } from "@/lib/prayer-times";
import { useAgendaInput } from "@/lib/use-study-plan";
import { cn } from "@/lib/utils";
import { useDayFocus } from "@/store/dayFocusStore";
import { feel, useFennec, type Mood } from "@/store/fennecStore";
import css from "./day-sky.module.css";

const FROM = 5 * 60;
const TO = 23 * 60 + 30;
const place = (m: number) => Math.min(1, Math.max(0, (m - FROM) / (TO - FROM)));

const nameOf = (it: AgendaItem) =>
  it.kind === "lecture" ? it.slot.course_name || it.slot.course_code : it.kind === "task" ? it.task.title : it.kind === "exam" ? it.exam.subject : it.name;

const HELLO: [Mood, string][] = [
  ["happy", "هلا!"],
  ["listen", "أسمعك، وش عندك؟"],
  ["proud", "كفو عليك!"],
];

export function DaySky({ now }: { now: Date }) {
  const input = useAgendaInput();
  const look = useLook((s) => s.look);
  const sync = useLook((s) => s.sync);
  useEffect(sync, [sync]);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const picked = useDayFocus((s) => s.minute);
  const pick = useDayFocus((s) => s.pick);
  useEffect(() => () => pick(null), [pick]);
  const minute = picked ?? nowMin;

  const items = useMemo(() => buildAgenda(now, { ...input, prayers: prayerTimesFor(now, ["dhuhr", "asr", "maghrib", "isha"]) }), [now, input]);
  const coming = useMemo(() => nextUp(now, input), [now, input]);

  // what the chosen hour holds: what is on then, or the next thing after it
  const at = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, minute), [now, minute]);
  const then = useMemo<NextUp | null>(() => {
    const item = items.find((i): i is NextUp["item"] => i.kind !== "prayer" && Math.max(i.end, i.start + 1) > minute);
    return item ? { item, dayOffset: 0, date: at, now: item.start <= minute } : null;
  }, [items, minute, at]);
  const shown = picked === null ? coming : then;
  const near = shown?.dayOffset === 0 ? shown.item : null;

  const words = useFennec((s) => s.words);
  const late = minute >= 22 * 60 || minute < FROM + 20;
  const night = minute >= 18 * 60 + 30 || minute < 5 * 60 + 40;
  const [turn, setTurn] = useState(0);

  return (
    <section data-stage aria-labelledby="next-title" className={cn(css.sky, "rounded-dialog shadow-card")} style={skyAt(Math.min(TO, Math.max(FROM, minute)), look)}>
      <svg className={css.stars} viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
        ))}
      </svg>

      <div className={css.words}>
        <NextUpBody next={shown} now={picked === null ? now : at} today={now} input={input} picked={picked !== null} />
        {picked !== null && (
          <p className="mt-3 flex items-center gap-3 text-small font-semibold">
            <span className="nums rounded-full bg-white/20 px-3 py-1">{formatMinutes(minute)}</span>
            <Button variant="bare" onClick={() => pick(null)} className="min-h-9 rounded-control font-bold underline underline-offset-4">
              ارجع للحين
            </Button>
          </p>
        )}
      </div>

      <div className={css.arc} aria-hidden>
        <svg className={css.path} viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M97 100Q50 -100 3 100" />
        </svg>
        {items.map((it, i) => (
          <i
            key={`${it.kind}${it.start}${i}`}
            className={css.mark}
            data-kind={it.kind}
            data-past={Math.max(it.end, it.start) < minute ? "" : undefined}
            data-near={it === near || (near && it.kind === near.kind && it.start === near.start) ? "" : undefined}
            style={{ "--k": place(it.start) } as CSSProperties}
          />
        ))}
        <i className={css.sun} data-moon={night ? "" : undefined} style={{ "--k": place(minute) } as CSSProperties} />
      </div>

      {/* the land is painted (public/look); the sun comes up from behind it, and after dark its lamps are lit */}
      <div className={css.land} aria-hidden />
      {night && <i className={css.lamps} aria-hidden />}
      <div className="sadu absolute inset-x-0 bottom-0 z-[5]" aria-hidden />

      <input
        type="range"
        min={FROM}
        max={TO}
        step={5}
        value={Math.min(TO, Math.max(FROM, minute))}
        aria-label="حرّك الشمس على يومك"
        aria-valuetext={[formatMinutes(minute), then && `${then.now ? "الحين" : "الجاي"} ${nameOf(then.item)}`].filter(Boolean).join("، ")}
        onChange={(e) => pick(Number(e.target.value))}
        className={css.scrub}
      />

      {/* he keeps to the left; pull the sun and he runs along under it */}
      <FennecPerch
        edge="floor"
        size={128}
        from={0.1}
        to={0.34}
        idle={late ? "sleepy" : picked !== null ? "listen" : "neutral"}
        follow={picked === null ? null : 0.97 - 0.94 * place(minute)}
        className={css.floor}
      />
      <Button
        variant="bare"
        className={css.fox}
        aria-label="سلّم على فطن"
        onClick={() => {
          const [m, w] = HELLO[turn % HELLO.length];
          setTurn(turn + 1);
          feel(m, { ms: 1800, words: w });
        }}
      />
      <span className={cn(css.say, "text-small font-bold")} data-on={words ? "" : undefined} role="status">
        {words}
      </span>
    </section>
  );
}
