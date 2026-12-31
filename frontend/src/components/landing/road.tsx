"use client";

/**
 * The landing page's road. First the building with its six rooms (rooms.tsx),
 * then a walk past them: at each, a question students ask, and the app's own
 * screen as the answer, working (screens.tsx).
 *
 * One page, two worlds: the look (lib/look.ts) brings its sky, ground and
 * buildings; the words, the screens and the way through are the same.
 *
 * Where there is room (road.module.css, the walk), the page's scroll carries
 * the world sideways, right to left like the reading, and فطن walks it
 * (road-guide.tsx). On a phone, and with reduced motion, every part is a
 * scene of its own, one under the other.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button, buttonClass } from "@/components/ds/button";
import { FennecHome } from "@/components/fennec/home";
import { RoomFrame } from "@/components/landing/frame";
import { Life } from "@/components/landing/life";
import { cn } from "@/lib/utils";
import css from "./road.module.css";

const RoadGuide = dynamic(() => import("./road-guide"), { ssr: false });

export interface Hour {
  id: string;
  /** Its name on the bar at the foot. */
  name: string;
  /** What a student asks… */
  title: string;
  /** …and what the app does about it. */
  text: string;
  href: string;
  cta: string;
  screen: ReactNode;
}

/** Wide and high enough to walk sideways in; the same words as in road.module.css. */
const WALK = "(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)";
/** Scroll from one part to the next, in window heights. */
const NEXT = 0.9;

/** This far off an hour, he sets out for the one after it: the world never rests between two. */
const LEAVE = 0.38;
/** How hard the world is pulled to where it is going: there in under a second, off and on softly. */
const PULL = 42;
/** The last of the way, in window widths, is walked at an even pace: a spring alone would creep for a second more. */
const LAST = 0.006;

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
  const sky = useRef<HTMLDivElement>(null);
  const state = useRef<RoadState>({ at: 0, drift: 0, walking: false });
  const [here, setHere] = useState(0);
  // the pictures further on are asked for when he sets out
  const [away, setAway] = useState(false);

  const go = useCallback((hour: number) => {
    const el = root.current;
    if (!el) return;
    if (state.current.walking) {
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + hour * NEXT * window.innerHeight, behavior: "smooth" });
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
      return Math.max(0, Math.min(hours.length, y / NEXT));
    };
    const place = (p: number) => {
      const px = p * stage.current!.clientWidth;
      const at = `translate3d(${px.toFixed(1)}px, 0, 0)`;
      world.current!.style.transform = at;
      skies.current!.style.transform = at;
      far.current!.style.transform = `translate3d(${(px * 0.3).toFixed(1)}px, 0, 0)`;
      far.current!.style.setProperty("--night", Math.max(0, Math.min(1, (p - 3.6) / 1.2)).toFixed(3));
      sky.current!.style.transform = `translate3d(${(px * 0.018).toFixed(1)}px, 0, 0)`;
      sky.current!.style.opacity = (1 - 0.72 * Math.max(0, Math.min(1, (p - 3) / 1.4))).toFixed(3);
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
      if (Math.abs(want - from) < LAST && Math.abs(speed) < 0.06) speed = Math.sign(want - from) * 0.04;
      const there = Math.abs(want - from) <= Math.max(0.0004, Math.abs(speed) * dt) && Math.abs(speed) < 0.06;
      const next = there ? want : from + speed * dt;
      if (there) speed = 0;
      s.drift = ((next - from) * stage.current!.clientWidth) / dt;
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
      } else for (const l of [world, skies, far, sky]) l.current!.removeAttribute("style");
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
    <div ref={root} data-road className={css.road} style={{ "--hours": hours.length, "--next": NEXT } as CSSProperties}>
      <div ref={stage} className={css.stage} data-away={away || undefined}>
        <div ref={skies} className={css.skies} aria-hidden>
          {["hero", ...hours.map((h) => h.id)].map((id) => (
            <div key={id} data-sky={id} />
          ))}
        </div>
        <div ref={sky} className={css.sky}>
          <Life />
        </div>
        <div ref={far} className={css.far} aria-hidden />

        <div ref={world} className={css.world}>
          <section data-hero data-sky="hero" className={css.hero}>
            {hero}
            <div className={css.sand} aria-hidden />
          </section>
          <section id="day" aria-label="وش يسوي لك فطن" className={css.day}>
            {hours.map((h, i) => (
              <article key={h.id} data-sky={h.id} aria-labelledby={`hour-${h.id}`} className={cn(css.hour, i > 2 && "dark")}>
                <div className={css.words}>
                  <h2 id={`hour-${h.id}`} className="scroll-mt-20 text-poster font-extrabold text-balance">{h.title}</h2>
                  <p className="mt-3 max-w-lg text-body font-medium lg:text-lead">{h.text}</p>
                  <Link href={h.href} prefetch={false} className={cn(css.go, "focus-ring")}>
                    {h.cta} <ArrowLeft className="size-4" aria-hidden />
                  </Link>
                </div>
                <div className={css.art} aria-hidden />
                <RoomFrame className={css.room} home>
                  {h.screen}
                </RoomFrame>
                <div className={css.sand} aria-hidden />
              </article>
            ))}
          </section>
        </div>

        {/* his road: it stays while the world goes by under it */}
        <div className={css.ground}>
          <FennecHome from={here ? 0.53 : 0.69} to={here ? 0.6 : 0.73} className="top-0" />
        </div>
        <nav aria-label="أقسام الصفحة" className={css.clock}>
          {hours.map((h, i) => (
            <Button key={h.id} variant="bare" className={css.tick} aria-current={here === i + 1 ? "step" : undefined} onClick={() => go(i + 1)}>
              {h.name}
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
