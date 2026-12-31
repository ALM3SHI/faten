"use client";

/**
 * فطن shows the way: he walks the drawn route from its start to the room
 * and sits down when he gets there. He keeps his size while
 * the plan is zoomed (--zoom, set by IndoorMap).
 */
import { useEffect, useRef } from "react";
import { useLook } from "@/lib/look";
import { Actor } from "@/components/fennec/actor";
import { coatOf } from "@/components/fennec/draw";
import { claimWhileSeen, useCompanion } from "@/store/companionStore";

const BOX = 150;
const SIZE = 76;
/** Seconds for the shortest and the longest way: enough to follow, never a wait. */
const TIME = [3.5, 9];

export default function RouteGuideCanvas({ path }: { path: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);

  useEffect(() => {
    useLook.getState().sync();
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", path);
    const length = line.getTotalLength();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
    canvas.width = canvas.height = BOX * dpr;
    const scale = SIZE / 100;
    let alive = true;
    let frame = 0;

    const actor = new Actor();
    const start = requestAnimationFrame(() => {
      if (!alive) return;
      const coat = coatOf(canvas);
      if (still) actor.settle("sit", "happy");
      const seconds = Math.min(TIME[1], Math.max(TIME[0], length / 11));
      let last = performance.now();
      let k = still ? 1 : 0;
      const step = (now: number) => {
        if (!alive) return;
        const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000));
        last = now;
        k = Math.min(1, k + dt / seconds);
        const at = line.getPointAtLength(k * length);
        const ahead = line.getPointAtLength(Math.min(length, k * length + 1.5));
        if (Math.abs(ahead.x - at.x) > 0.25) actor.dir = ahead.x > at.x ? 1 : -1;
        canvas.style.left = `${at.x}%`;
        canvas.style.top = `${at.y}%`;
        // his feet keep pace with the plan as it is drawn now
        const px = ((length / seconds) * dt * (canvas.parentElement?.getBoundingClientRect().width ?? 0)) / 100;
        actor.gait = k < 1 ? (px / dt / scale > 90 ? "trot" : "walk") : null;
        actor.posture = "sit";
        actor.face = k < 1 ? "listen" : "happy";
        if (!still) actor.step(dt, dt ? px / dt / scale : 0);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, BOX, BOX);
        g.imageSmoothingQuality = "high";
        if (!useCompanion.getState().visiting) actor.draw(g, BOX / 2, BOX - 4, scale, coat);
        if (!still) frame = requestAnimationFrame(step);
      };
      step(last);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(start);
    };
  }, [path, look]);
  useEffect(() => claimWhileSeen(ref.current!), []);

  return (
    <canvas
      ref={ref}
      data-fox
      aria-hidden
      className="pointer-events-none absolute"
      style={{ width: BOX, height: BOX, transformOrigin: "50% 100%", transform: "translate(-50%, -100%) scale(calc(1 / var(--zoom, 1)))" }}
    />
  );
}
