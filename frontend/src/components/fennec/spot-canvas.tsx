"use client";

import { useEffect, useRef } from "react";
import { CALM, LIVELY, pace } from "@/lib/pace";
import { Actor, FACE_OF } from "@/components/fennec/actor";
import { coatOf } from "@/components/fennec/draw";
import type { PoseName } from "@/lib/fennec-pose";
import { useLook } from "@/lib/look";
import { claimWhileSeen, useCompanion } from "@/store/companionStore";
import { useFennec, type Mood } from "@/store/fennecStore";

/** فطن in one place of his own: he sits, looks at the pointer, and shows how things went. */
export default function SpotCanvas({ mood = "neutral", pose = "sit", size, talk, className }: { mood?: Mood; pose?: PoseName; size: number; /** Changes when he has something new to say: his mouth goes with it for a moment. */ talk?: number | string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);
  const want = useRef({ mood, pose });
  useEffect(() => {
    want.current = { mood, pose };
  }, [mood, pose]);
  const saying = useRef(0);
  useEffect(() => {
    if (talk !== undefined) saying.current = 2.4;
  }, [talk]);
  useEffect(() => claimWhileSeen(ref.current!), []);

  useEffect(() => {
    useLook.getState().sync();
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [size * 1.5, size * 1.16];
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const actor = new Actor();
    const face = () => {
      const said = useFennec.getState().mood;
      return FACE_OF[said === "neutral" ? want.current.mood : said];
    };
    actor.settle(want.current.pose, face());
    // his look's colours are on <html> by the first frame, not before
    let coat = coatOf(canvas);
    let last = 0;
    let seen = true;
    const paint = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!useCompanion.getState().visiting) actor.draw(g, w * 0.5, h - 3, size / 100, coat);
    };
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      actor.gaze = { x: (e.clientX - (r.left + r.width / 2)) / (size / 100), y: (e.clientY - (r.top + r.height * 0.45)) / (size / 100) };
    };
    let rested = false;
    const step = (now: number) => {
      if (!seen) return 600;
      if (now - last < LIVELY - 4) return 0;
      const dt = Math.min(rested ? 0.2 : 0.05, (now - last) / 1000);
      last = now;
      actor.posture = want.current.pose;
      actor.face = face();
      if (saying.current) {
        actor.talk = saying.current;
        saying.current = 0;
      }
      actor.step(dt);
      paint();
      rested = actor.calm && !saying.current;
      return rested ? CALM : LIVELY;
    };
    let loop: ReturnType<typeof pace> | undefined;
    const frame = requestAnimationFrame((now) => {
      coat = coatOf(canvas);
      if (still) return paint();
      last = now;
      loop = pace(step);
    });
    const off = still ? useFennec.subscribe(() => { actor.settle(want.current.pose, face()); paint(); }) : undefined;
    if (!still) window.addEventListener("pointermove", move, { passive: true });
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watch.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      loop?.stop();
      window.removeEventListener("pointermove", move);
      watch.disconnect();
      off?.();
    };
  }, [look, size]);

  return <canvas ref={ref} aria-hidden className={className} style={{ width: size * 1.5, height: size * 1.16 }} />;
}
