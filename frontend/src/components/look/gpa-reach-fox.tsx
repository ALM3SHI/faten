"use client";

/**
 * فطن on the road of hours (gpa-reach.tsx): he stands at the hours passed, and
 * walks the new stretch once when some were added since this device last saw
 * him. He never goes back: hours passed are not lost. A picture only.
 */
import { useEffect, useRef } from "react";
import { CALM, LIVELY, pace } from "@/lib/pace";
import { Actor } from "@/components/fennec/actor";
import { coatOf } from "@/components/fennec/draw";
import { useLook } from "@/lib/look";
import { claimWhileSeen, useCompanion } from "@/store/companionStore";
import { useTranscriptStore } from "@/store/transcriptStore";

const SIZE = 50;
const HEIGHT = 66;
const KEY = "faten-road";

/** The hours this device last saw this student at. */
function lastSeen(owner: string | null): number | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { owner?: string | null; hours?: number } | null;
    return kept && kept.owner === owner && typeof kept.hours === "number" ? kept.hours : null;
  } catch {
    return null;
  }
}

export default function GpaReachFox({ hours, x, ground, proud, onMove }: { hours: number; x: (hours: number) => number; /** The road, from the top of the picture. */ ground: number; proud: boolean; /** Where the walked part of the road ends. */ onMove: (x: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);
  const place = useRef({ hours, x, proud, onMove });
  const again = useRef<() => void>(undefined);
  useEffect(() => {
    place.current = { hours, x, proud, onMove };
    again.current?.();
  }, [hours, x, proud, onMove]);
  useEffect(() => claimWhileSeen(ref.current!), []);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const owner = useTranscriptStore.getState().ownerUid;
    const kept = lastSeen(owner);
    let at = still || kept === null ? place.current.hours : Math.min(kept, place.current.hours);
    let coat = coatOf(canvas);
    const actor = new Actor();
    actor.dir = -1;
    actor.settle("sit", "happy");
    let frame = 0;
    let last = 0;
    let seen = true;

    const paint = (dt: number) => {
      const { hours: want, x: px, proud: high, onMove: tell } = place.current;
      if (still) at = want;
      const walking = at < want - 0.01;
      let speed = 0;
      if (walking) {
        speed = 70;
        const perHour = Math.max(0.2, Math.abs(px(at) - px(at + 1)));
        at = Math.min(want, at + (speed * (SIZE / 100) * dt) / perHour);
        if (at >= want - 0.01) at = want;
      } else at = want;
      tell(px(at));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      if (canvas.width !== Math.round(w * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(HEIGHT * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, HEIGHT);
      actor.gait = walking ? "walk" : null;
      actor.posture = "sit";
      actor.face = walking ? "listen" : high ? "proud" : "happy";
      if (still) actor.settle();
      else actor.step(dt, speed);
      if (!useCompanion.getState().visiting) actor.draw(g, px(at), HEIGHT - 3, SIZE / 100, coat);
    };
    let loop: ReturnType<typeof pace> | undefined;
    let rested = false;
    const step = (now: number) => {
      if (!seen) return 600;
      if (now - last < LIVELY - 4) return 0;
      const dt = Math.min(rested ? 0.2 : 0.05, (now - last) / 1000);
      last = now;
      paint(dt);
      rested = actor.calm && at >= place.current.hours;
      return rested ? CALM : LIVELY;
    };
    // his look's colours are on <html> by the first frame, not before
    frame = requestAnimationFrame((now) => {
      coat = coatOf(canvas);
      paint(0);
      if (still) again.current = () => paint(0);
      else {
        last = now;
        loop = pace(step);
      }
    });
    try {
      localStorage.setItem(KEY, JSON.stringify({ owner, hours: place.current.hours }));
    } catch {
      // private mode: he simply stands where he is
    }
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watch.observe(canvas);
    return () => {
      again.current = undefined;
      cancelAnimationFrame(frame);
      loop?.stop();
      watch.disconnect();
    };
  }, [look]);

  return <canvas ref={ref} data-fox aria-hidden className="pointer-events-none absolute inset-x-0 w-full" style={{ top: ground - HEIGHT + 4, height: HEIGHT }} />;
}
