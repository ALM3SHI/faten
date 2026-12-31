"use client";

/**
 * فطن on the landing road. The same body as on the app's pages
 * (components/companion/walker.ts): he walks while the world goes by, and at
 * every hour gets to its screen and points at the thing to press.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { Walker } from "@/components/companion/walker";
import css from "@/components/companion/companion.module.css";
import { Button } from "@/components/ds/button";
import { FACE_OF } from "@/components/fennec/actor";
import { useLook } from "@/lib/look";
import { useFennec } from "@/store/fennecStore";
import type { RoadState } from "./road";
import { TIDY } from "./rooms";

/** Where he may stand: roofs and the ground, never in front of what a screen shows. */
const ON = "[data-ledge=roof], [data-fennec-home]";

const LINES: Record<string, string> = {
  today: "غبت اليوم؟ اضغطها وشوف كم باقي لك.",
  map: "اختر مكان، وأوريك الطريق.",
  lesson: "اضغط «التالية» وشوف وش يصير.",
  chat: "هذا المصدر. اضغطه واقرأ المادة بنفسك.",
  week: "فاتك يوم؟ جرّب هالزر.",
  record: "جرّب ترفع درجة، وشوف معدلك.",
};

export default function RoadGuide({ state }: { state: RefObject<RoadState> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const walker = useRef<Walker | null>(null);
  const [line, setLine] = useState("");
  const look = useLook((s) => s.look);

  useEffect(() => {
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    useLook.getState().sync();
    let gone = false;
    const w = new Walker(
      canvas.current!,
      hit.current!,
      ring.current!,
      bubble.current!,
      {
        onGone: () => {
          gone = true;
          setLine("");
        },
        onLand: (hard) => {
          if (hard) say("آي! طيب طيب…", 1800);
        },
      },
      window.innerWidth < 640 ? 84 : 118,
      motion,
    );
    walker.current = w;
    // the rest of the page is for reading
    w.within = canvas.current!.closest("[data-road]");
    w.solids = ON;
    w.drift = () => (state.current.walking ? state.current.drift : 0);
    const told = new Set<string>();
    let still = 0;
    let busy = false;
    let hush: ReturnType<typeof setTimeout> | undefined;
    const say = (text: string, ms: number) => {
      clearTimeout(hush);
      setLine(text);
      hush = setTimeout(quiet, ms);
    };
    const quiet = () => {
      clearTimeout(hush);
      setLine("");
      busy = false;
      w.relax();
    };
    const enter = setTimeout(() => w.enter(() => { w.say("wave"); say("هلا! أنا فطن. خلني أرتّبها لك.", 5200); busy = true; }), 500);

    /** The hour the reader is at: the one whose screen is well inside the window. */
    const hourHere = () => {
      for (const id of Object.keys(LINES)) {
        const el = document.querySelector(`[data-fennec="road-${id}"]`);
        const r = el?.getBoundingClientRect();
        if (r && r.width && r.left > 0 && r.right < window.innerWidth && r.top > window.innerHeight * 0.16 && r.bottom < window.innerHeight * 0.86) return { id, el: el! };
      }
      return null;
    };
    let y = window.scrollY;
    const tick = setInterval(() => {
      if (document.hidden || gone) return;
      const moved = Math.abs(window.scrollY - y) > 2 || Math.abs(state.current.drift) > 20;
      y = window.scrollY;
      still = moved ? 0 : still + 1;
      // past his road, his words stay behind with him
      const past = (w.within?.getBoundingClientRect().bottom ?? 0) < window.innerHeight * 0.4;
      if (busy && (moved || past)) quiet();
      if (past) return;
      if (still < 5 || busy || !w.here || w.flying) return;
      // the opening is his «hello»: the first hour's screen is in it, but its turn is next
      if (state.current.walking && state.current.at < 0.6) return;
      const hour = hourHere();
      if (!hour || told.has(hour.id)) return;
      told.add(hour.id);
      busy = true;
      // from the screen's edge or the ground, never in front of what it shows; on a phone, without words
      const room = state.current.walking;
      w.show(hour.el, () => (room ? say(LINES[hour.id], 6500) : (hush = setTimeout(quiet, 4500))), ON);
    }, 150);
    // the things of the opening: he takes each as it comes and throws it into its room
    const throws: ReturnType<typeof setTimeout>[] = [];
    const tidy = (e: Event) => {
      const { count, each } = (e as CustomEvent<{ count: number; each: number }>).detail;
      if (busy) quiet();
      for (let i = 0; i < count; i++) {
        throws.push(
          setTimeout(() => {
            if (!w.here || w.flying) return;
            w.actor.dir = -1;
            w.actor.face = "happy";
            w.hop();
          }, i * each + 260),
        );
      }
    };
    window.addEventListener(TIDY, tidy);
    // what the reader does on a screen shows on him
    const off = useFennec.subscribe((s, before) => {
      if (s.mood === before.mood || s.mood === "neutral") return;
      if (busy) quiet();
      w.feel(FACE_OF[s.mood], 2.4);
    });
    return () => {
      clearInterval(tick);
      clearTimeout(enter);
      clearTimeout(hush);
      off();
      throws.forEach(clearTimeout);
      window.removeEventListener(TIDY, tidy);
      w.stop();
      walker.current = null;
    };
  }, [state]);

  useEffect(() => {
    const id = requestAnimationFrame(() => walker.current?.recolour());
    return () => cancelAnimationFrame(id);
  }, [look]);

  const greet = () => {
    const w = walker.current;
    if (!w) return;
    w.feel("love", 2);
    w.hop();
  };

  return (
    <div className={css.layer} data-companion>
      <div ref={ring} hidden className={css.ring} aria-hidden />
      <canvas ref={canvas} hidden className={css.body} aria-hidden />
      <Button ref={hit} hidden variant="bare" className={css.hit} aria-label="سلّم على فطن" onClick={greet} />
      <div ref={bubble} hidden={!line} className={css.bubble} dir="rtl">
        <p role="status" className="text-small font-semibold">{line}</p>
      </div>
    </div>
  );
}
