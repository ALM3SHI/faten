"use client";

/**
 * «سماء يومك» — the top of «اليوم». The sun stands where the time is, over the
 * student's own lectures, sessions and prayers; pull it along the day to see
 * what each hour holds. At rest it says what «التالي» always said, with the
 * same actions.
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Fennec } from "@/components/fennec/fennec";
import { Button } from "@/components/ds/button";
import { NextUpBody } from "@/components/dashboard/today-view";
import { buildAgenda, formatMinutes, nextUp, type AgendaItem, type NextUp } from "@/lib/agenda";
import { useLook, type Look } from "@/lib/look";
import { prayerTimesFor } from "@/lib/prayer-times";
import { useAgendaInput } from "@/lib/use-study-plan";
import { cn } from "@/lib/utils";
import { useDayFocus } from "@/store/dayFocusStore";
import { feel, useFennec, type Mood } from "@/store/fennecStore";
import css from "./day-sky.module.css";

const FROM = 5 * 60;
const TO = 23 * 60 + 30;
const place = (m: number) => Math.min(1, Math.max(0, (m - FROM) / (TO - FROM)));

/** Minute, the sky's three colours from the top down, and how much of it is night. */
type Tone = [number, string, string, string, number];
const SKIES: Record<Look, Tone[]> = {
  faten: [
    [300, "#1B1464", "#4A3BD6", "#FF9E8A", 0.6],
    [400, "#3B3FD8", "#5C69F5", "#FFC9A8", 0],
    [720, "#2F55E8", "#3F7BF2", "#8FD3FF", 0],
    [960, "#3D4BE0", "#5A68F2", "#FFD9A0", 0],
    [1050, "#3A1E9E", "#8A3FC9", "#FF8C7A", 0],
    [1130, "#17104F", "#33239A", "#6A48C9", 0.85],
    [1410, "#0B0830", "#1C1463", "#352694", 1],
  ],
  desert: [
    [300, "#3A1D3D", "#8A4246", "#F6B26B", 0.5],
    [350, "#8A4238", "#C06A3C", "#FBDDA4", 0],
    [420, "#24707F", "#3F8C8C", "#FBDDA4", 0],
    [720, "#176F83", "#2C8D95", "#F3E0AE", 0],
    [960, "#23707D", "#B0713A", "#F7D493", 0],
    [1050, "#7A2435", "#B84A29", "#FBB04E", 0],
    [1130, "#24123A", "#5B2748", "#B4552F", 0.85],
    [1410, "#120A24", "#2B1638", "#5A2A3C", 1],
  ],
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => `rgb(${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k)).join(" ")})`;

function skyAt(minute: number, look: Look): CSSProperties {
  const tones = SKIES[look];
  const i = Math.max(0, tones.findLastIndex((t) => t[0] <= minute));
  const a = tones[i];
  const b = tones[Math.min(i + 1, tones.length - 1)];
  const k = a === b ? 0 : (minute - a[0]) / (b[0] - a[0]);
  const night = a[4] + (b[4] - a[4]) * k;
  return { "--sky-1": mix(a[1], b[1], k), "--sky-2": mix(a[2], b[2], k), "--sky-3": mix(a[3], b[3], k), "--night": night, "--light": 1 - night * 0.5 } as CSSProperties;
}

const STARS = (() => {
  let s = 7;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 80 }, () => ({ x: Math.round(next() * 1000), y: Math.round(next() ** 1.4 * 300), r: 0.6 + next() * 1.3, o: 0.35 + next() * 0.65 }));
})();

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

  const mood = useFennec((s) => s.mood);
  const words = useFennec((s) => s.words);
  const late = minute >= 22 * 60 || minute < FROM + 20;
  const night = minute >= 18 * 60 + 30 || minute < 5 * 60 + 40;
  const [turn, setTurn] = useState(0);

  return (
    <section aria-labelledby="next-title" className={cn(css.sky, "rounded-dialog shadow-card")} style={skyAt(Math.min(TO, Math.max(FROM, minute)), look)}>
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

      <svg className={css.land} viewBox="0 0 1000 170" preserveAspectRatio="none" aria-hidden>
        <path fill="var(--land-1)" d="M0 90C150 20 300 70 450 80C620 92 760 10 1000 60V170H0Z" />
        <path fill="var(--land-2)" d="M0 120C200 80 340 130 560 118C740 108 860 70 1000 100V170H0Z" />
        <path fill="var(--land-3)" d="M0 150C260 118 520 160 1000 132V170H0Z" />
      </svg>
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

      <div className={css.fox}>
        <Button
          variant="bare"
          className="absolute inset-0 rounded-full"
          aria-label="سلّم على فطن"
          onClick={() => {
            const [m, w] = HELLO[turn % HELLO.length];
            setTurn(turn + 1);
            feel(m, { ms: 1800, words: w });
          }}
        >
          <Fennec mood={mood === "neutral" ? (late ? "sleepy" : picked !== null ? "listen" : "neutral") : mood} />
          <i className={css.paw} />
          <i className={css.paw} />
        </Button>
        <span className={cn(css.say, "text-small font-bold")} data-on={words ? "" : undefined} role="status">
          {words}
        </span>
      </div>
    </section>
  );
}
