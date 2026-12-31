"use client";

/**
 * فطن on the painted path (look/gpa-climb.tsx): he walks from the foot of the
 * mountain up to where the student stands, leaving his track behind him, and
 * walks on or back when the number changes. A picture only: the numbers beside
 * it say the same.
 */
import { useEffect, useRef } from "react";
import { onPath } from "@/lib/climb";
import { useLook } from "@/lib/look";
import { Actor } from "@/components/fennec/actor";
import { coatOf } from "@/components/fennec/draw";
import { claimWhileSeen, useCompanion } from "@/store/companionStore";

/** Room above the land's box, so his ears show on the peak. */
const HEADROOM = 84;
const SIZE = 78;

export default function ClimberCanvas({ k, there }: { k: number; there: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);
  const goal = useRef({ k, there });
  const wake = useRef<() => void>(undefined);
  useEffect(() => {
    goal.current = { k, there };
    wake.current?.();
  }, [k, there]);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scale = SIZE / 100;
    let alive = true;
    let frame = 0;
    let seen = true;
    let at = 0;
    let last = performance.now();
    let dpr = 1;

    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    fit();

    const actor = new Actor();
    actor.settle("sit", "happy");
    let coat = coatOf(canvas);
    const start = requestAnimationFrame(() => {
      if (!alive) return;
      coat = coatOf(canvas);
      const point = (v: number): [number, number] => {
        const { x, y } = onPath(v, look);
        return [((100 - x) / 100) * canvas.clientWidth, HEADROOM + (y / 100) * (canvas.clientHeight - HEADROOM)];
      };
      const paint = (dt: number) => {
        const want = goal.current.k;
        const width = canvas.clientWidth;
        let pace = 0;
        const moving = !still && Math.abs(want - at) > 0.002;
        const [x0] = point(at);
        if (still) at = want;
        else if (moving) {
          // his feet set the pace; a long way is walked faster
          pace = 62 + Math.abs(want - at) * 90;
          const px = pace * scale * dt;
          const length = width * 0.42;
          at += Math.sign(want - at) * Math.min(Math.abs(want - at), px / length);
        }
        const [x, y] = point(at);
        if (moving && Math.abs(x - x0) > 0.05) actor.dir = x > x0 ? 1 : -1;

        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, width, canvas.clientHeight);
        g.imageSmoothingQuality = "high";
        g.strokeStyle = "#fff";
        g.lineWidth = 3.5;
        g.lineCap = "round";
        g.setLineDash([1, 7]);
        g.beginPath();
        for (let i = 0; i <= 60; i++) g.lineTo(...point((at * i) / 60));
        g.stroke();
        g.setLineDash([]);

        actor.gait = moving ? "walk" : null;
        actor.posture = goal.current.there ? "wave" : "sit";
        actor.face = moving ? "listen" : goal.current.there ? "proud" : "happy";
        if (still) actor.settle();
        else actor.step(dt, pace);
        if (!useCompanion.getState().visiting) actor.draw(g, x, y + 2, scale, coat);
      };
      if (still) {
        wake.current = () => paint(0);
        wake.current();
        return;
      }
      const tick = (now: number) => {
        if (!alive) return;
        frame = requestAnimationFrame(tick);
        if (!seen || document.hidden || (Math.abs(goal.current.k - at) < 0.002 && now - last < 32)) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        paint(dt);
      };
      frame = requestAnimationFrame(tick);
    });

    const resize = new ResizeObserver(() => {
      fit();
      wake.current?.();
    });
    resize.observe(canvas);
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watch.observe(canvas);
    return () => {
      alive = false;
      wake.current = undefined;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(start);
      resize.disconnect();
      watch.disconnect();
    };
  }, [look]);
  useEffect(() => claimWhileSeen(ref.current!), []);

  return <canvas ref={ref} data-fox aria-hidden className="absolute left-0 w-full" style={{ top: -HEADROOM, height: `calc(100% + ${HEADROOM}px)` }} />;
}
