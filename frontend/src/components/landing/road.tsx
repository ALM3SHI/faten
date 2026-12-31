"use client";

/**
 * The landing page's road: one student's day as a walk through فطن's world,
 * from the house at dawn to the peak at night. At every hour the app's own
 * screen stands in the sand and works (screens.tsx).
 *
 * Where there is room (road.module.css, WALK), the page's scroll carries the
 * whole world sideways, right to left like the reading, and فطن walks it
 * (road-guide.tsx). On a phone, and with reduced motion, every hour is a
 * scene of its own, one under the other. The words and the screens are the
 * same elements in both, always in the page.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button, buttonClass } from "@/components/ds/button";
import { FennecHome } from "@/components/fennec/home";
import { cn } from "@/lib/utils";
import css from "./road.module.css";

const RoadGuide = dynamic(() => import("./road-guide"), { ssr: false });

export interface Hour {
  id: string;
  time: string;
  half: string;
  title: string;
  text: string;
  href: string;
  cta: string;
  /** What stands there: public/landing/road, its size, its height next to the others. */
  art: { name: string; w: number; h: number; tall: number };
  screen: ReactNode;
}

/** Wide and high enough to walk sideways in; the same words as in road.module.css. */
const WALK = "(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)";
/** Scroll from the opening to the first hour, and from one hour to the next, in window heights. */
const FIRST = 0.7;
const NEXT = 0.9;
/** The opening's share of the window: the first hour's screen stands in the rest. */
const HERO = 0.46;

/** This far off an hour, he sets out for the one after it: the world never rests between two. */
const LEAVE = 0.38;
/** How hard the world is pulled to where it is going: there in under a second, off and on softly. */
const PULL = 30;
/** How far the world has gone by at a place on the way, in window widths. */
const panOf = (p: number) => (p < 1 ? p * HERO : HERO + (p - 1));

export interface RoadState {
  /** Where on the way: 0 the opening, 1… the hours. */
  at: number;
  /** Pixels a second the ground goes by, to the right. */
  drift: number;
  walking: boolean;
}

export function Road({ hours, hero }: { hours: Hour[]; hero: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const skies = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const state = useRef<RoadState>({ at: 0, drift: 0, walking: false });
  const [here, setHere] = useState(0);
  // the pictures further on are asked for when he sets out
  const [away, setAway] = useState(false);

  const go = useCallback((hour: number) => {
    const el = root.current;
    if (!el) return;
    if (state.current.walking) {
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + (hour < 1 ? 0 : FIRST + (hour - 1) * NEXT) * window.innerHeight, behavior: "smooth" });
    } else el.querySelectorAll("article")[hour - 1]?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const el = root.current!;
    const wide = window.matchMedia(WALK);
    const s = state.current;
    let frame = 0;
    let last = 0;
    let x = 0;
    let speed = 0;
    let stop = 0;
    const target = () => {
      const y = -el.getBoundingClientRect().top / window.innerHeight;
      const p = y < FIRST ? y / FIRST : 1 + (y - FIRST) / NEXT;
      return Math.max(0, Math.min(hours.length, p));
    };
    const place = (p: number) => {
      const px = panOf(p) * stage.current!.clientWidth;
      const at = `translate3d(${px.toFixed(1)}px, 0, 0)`;
      world.current!.style.transform = at;
      skies.current!.style.transform = at;
      far.current!.style.transform = `translate3d(${(px * 0.3).toFixed(1)}px, 0, 0)`;
      far.current!.style.setProperty("--night", Math.max(0, Math.min(1, (p - 3.6) / 1.2)).toFixed(3));
      return px;
    };
    /** The hour to be at, given how far the page is scrolled and where he is now. */
    const arrive = () => {
      const p = target();
      while (p > stop + LEAVE && stop < hours.length) stop++;
      while (p < stop - LEAVE && stop > 0) stop--;
      return stop;
    };
    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000) || 0.016;
      last = now;
      const want = arrive();
      const from = x;
      speed += ((want - from) * PULL - speed * 2 * Math.sqrt(PULL)) * dt;
      const there = Math.abs(want - from) < 0.0006 && Math.abs(speed) < 0.01;
      const next = there ? want : from + speed * dt;
      if (there) speed = 0;
      s.drift = ((panOf(next) - panOf(from)) * stage.current!.clientWidth) / dt;
      s.at = x = next;
      place(next);
      setHere(want);
      frame = next === want ? 0 : requestAnimationFrame(tick);
      if (!frame) s.drift = 0;
    };
    const wake = () => {
      if (window.scrollY > 4) setAway(true);
      if (!s.walking || frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const fit = () => {
      s.walking = wide.matches;
      if (s.walking) {
        stop = Math.round(target());
        s.at = x = stop;
        speed = 0;
        place(x);
        setHere(stop);
      } else for (const l of [world, skies, far]) l.current!.style.transform = "";
      wake();
    };
    fit();
    const idle = setTimeout(() => setAway(true), 2500);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", fit);
    // the keyboard brings the world to what it reached
    const reach = (e: FocusEvent) => {
      if (!s.walking || !(e.target as Element).matches(":focus-visible")) return;
      const i = [...el.querySelectorAll("article")].findIndex((a) => a.contains(e.target as Node));
      if (i >= 0 && Math.abs(target() - (i + 1)) > 0.3) go(i + 1);
      else if (i < 0 && (e.target as Element).closest("[data-hero]") && target() > 0.3) go(0);
    };
    el.addEventListener("focusin", reach);
    // a link to an hour walks there
    const day = (e: MouseEvent) => {
      const to = (e.target as Element).closest?.('a[href="#day"], a[href^="#hour-"]')?.getAttribute("href");
      if (!to || !s.walking) return;
      e.preventDefault();
      go(1 + Math.max(0, [...el.querySelectorAll("article")].findIndex((a) => `#${a.getAttribute("aria-labelledby")}` === to)));
    };
    document.addEventListener("click", day);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", fit);
      el.removeEventListener("focusin", reach);
      document.removeEventListener("click", day);
    };
  }, [hours.length, go]);

  return (
    <div ref={root} data-road className={css.road} style={{ "--hours": hours.length, "--first": FIRST, "--next": NEXT } as CSSProperties}>
      <div ref={stage} className={css.stage}>
        <div ref={skies} className={css.skies} aria-hidden>
          {["hero", ...hours.map((h) => h.id)].map((id) => (
            <div key={id} data-sky={id} />
          ))}
        </div>
        <div ref={far} className={css.far} aria-hidden />

        <div ref={world} className={css.world}>
          <section data-hero data-sky="hero" className={css.hero}>
            {hero}
            <div className={css.sand} aria-hidden />
            <div className={css.line}>
              <FennecHome from={0.3} to={0.7} className="top-0" />
            </div>
          </section>
          <section id="day" aria-label="يومك مع فطن" className={css.day}>
            {hours.map((h, i) => (
              <article key={h.id} data-sky={h.id} aria-labelledby={`hour-${h.id}`} className={cn(css.hour, i > 2 && "dark")}>
                <div className={css.words}>
                  <p className="text-subheading font-bold">
                    <span className="nums" dir="ltr">{h.time}</span> {h.half}
                  </p>
                  <h2 id={`hour-${h.id}`} className="mt-1 text-scene font-extrabold text-balance">{h.title}</h2>
                  <p className="mt-3 max-w-lg text-body font-medium lg:text-lead">{h.text}</p>
                  <Link href={h.href} prefetch={false} className={cn(css.go, "focus-ring")}>
                    {h.cta} <ArrowLeft className="size-4" aria-hidden />
                  </Link>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer */}
                <img
                  src={`/landing/road/${h.art.name}.webp`}
                  alt=""
                  width={h.art.w}
                  height={h.art.h}
                  loading={away ? "eager" : "lazy"}
                  decoding="async"
                  className={css.art}
                  style={{ "--tall": h.art.tall, "--ratio": h.art.w / h.art.h } as CSSProperties}
                />
                <div className={css.screen}>{h.screen}</div>
                <div className={css.sand} aria-hidden />
                <div className={css.line}>
                  <FennecHome from={0.12} to={0.88} className="top-0" />
                </div>
              </article>
            ))}
          </section>
        </div>

        {/* his road: it stays while the world goes by under it */}
        <div className={css.ground}>
          <FennecHome from={0.5} to={0.57} className="top-0" />
        </div>
        <nav aria-label="ساعات اليوم" className={css.clock}>
          {hours.map((h, i) => (
            <Button key={h.id} variant="bare" className={css.tick} aria-current={here === i + 1 ? "step" : undefined} aria-label={`${h.time} ${h.half}: ${h.title}`} onClick={() => go(i + 1)}>
              <span className="nums" dir="ltr" aria-hidden>{h.time}</span>
            </Button>
          ))}
        </nav>
      </div>
      <RoadGuide state={state} />
    </div>
  );
}

/** The call to action over the painted sky. */
export const skyButton = (quiet = false) => buttonClass({ variant: quiet ? "bare" : "primary", size: "lg", className: quiet ? css.quiet : "text-body" });
