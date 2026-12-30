"use client";

/**
 * فطن shows the way: he walks the drawn route from its start to the room, a
 * map in his mouth, and sits down when he gets there. He keeps his size while
 * the plan is zoomed (--zoom, set by IndoorMap).
 */
import { useEffect, useRef } from "react";
import { HEIGHT, WALK, stride, strideLength } from "@/lib/fennec-rig";
import { useLook } from "@/lib/look";
import { Puppet } from "@/components/fennec/puppet";
import { fennecPicture } from "@/components/fennec/picture";

const BOX = 130;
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
    const scale = SIZE / HEIGHT;
    let alive = true;
    let frame = 0;

    void fennecPicture(look).then((img) => {
      if (!alive) return;
      const puppet = new Puppet(g, img);
      const seconds = Math.min(TIME[1], Math.max(TIME[0], length / 11));
      let phase = 0;
      let faceRight = false;
      let last = performance.now();
      let k = still ? 1 : 0;
      const step = (now: number) => {
        if (!alive) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        k = Math.min(1, k + dt / seconds);
        const at = line.getPointAtLength(k * length);
        const ahead = line.getPointAtLength(Math.min(length, k * length + 1.5));
        if (Math.abs(ahead.x - at.x) > 0.25) faceRight = ahead.x > at.x;
        canvas.style.left = `${at.x}%`;
        canvas.style.top = `${at.y}%`;
        // his feet keep pace with the plan as it is drawn now
        const px = ((length / seconds) * dt * (canvas.parentElement?.getBoundingClientRect().width ?? 0)) / 100;
        phase += px / (strideLength(WALK) * scale);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, BOX, BOX);
        g.imageSmoothingQuality = "high";
        g.save();
        g.translate(0, BOX - 4);
        if (k < 1) puppet.walking(BOX / 2, scale, faceRight, stride(phase, WALK), "curious", "map");
        else puppet.sitting(BOX / 2, scale, faceRight, still ? 1 : now / 1000, "happy", 0, 0);
        g.restore();
        if (!still) frame = requestAnimationFrame(step);
      };
      step(last);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [path, look]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute"
      style={{ width: BOX, height: BOX, transformOrigin: "50% 100%", transform: "translate(-50%, -100%) scale(calc(1 / var(--zoom, 1)))" }}
    />
  );
}
