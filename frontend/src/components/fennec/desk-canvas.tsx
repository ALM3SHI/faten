"use client";

import { useEffect, useRef } from "react";
import { Actor } from "@/components/fennec/actor";
import { drawBefore, drawDesk, workPose, type Tool } from "@/components/fennec/desk";
import { coatOf } from "@/components/fennec/draw";
import { useLook } from "@/lib/look";
import { claimWhileSeen } from "@/store/companionStore";

/** What of his world the picture shows: from behind his tail to the desk's end, and over his ears. */
const LEFT = 64;
const WIDE = 156;
const HIGH = 106;
/** Seconds the old thing takes off the desk and the new one onto it. */
const SWAP = 0.34;

/** فطن at his desk, doing `tool` with his paws. `done`: finished steps, each a sheet on the pile. */
export default function DeskCanvas({ tool, done, size }: { tool: Tool; done: number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);
  const want = useRef({ tool, done });
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    want.current = { tool, done };
    redraw.current();
  }, [tool, done]);
  useEffect(() => claimWhileSeen(ref.current!), []);

  useEffect(() => {
    useLook.getState().sync();
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = size / 100;
    canvas.width = WIDE * scale * dpr;
    canvas.height = HIGH * scale * dpr;
    const actor = new Actor();
    // he sits on the reading side and works towards the words
    actor.dir = -1;
    actor.settle("sit", "listen");
    let { tool: now, done: piled } = want.current;
    let coat = coatOf(canvas);
    let wood = "";
    let t = 0;
    let swap = SWAP / 2;
    let glad = 0;
    let frame = 0;
    let last = 0;

    const paint = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, WIDE * scale, HIGH * scale);
      const [x, y] = [(WIDE - LEFT) * scale, (HIGH - 2) * scale];
      const side = (paintIt: () => void) => {
        g.save();
        g.translate(x, y);
        g.scale(-scale, scale);
        paintIt();
        g.restore();
      };
      // changing hands: the thing sinks into the desk, the next comes up
      const up = Math.abs(1 - (2 * swap) / SWAP);
      side(() => drawDesk(g, now, t, coat, wood, piled, up));
      actor.draw(g, x, y, scale, coat);
      side(() => drawBefore(g, now, t, coat, up));
    };
    const tick = (at: number) => {
      frame = requestAnimationFrame(tick);
      if (document.hidden || at - last < 30) return;
      const dt = Math.min(0.05, (at - last) / 1000);
      last = at;
      t += dt;
      const { tool: next, done: count } = want.current;
      if (count > piled) glad = 0.9;
      piled = count;
      if (next !== now && swap <= 0) swap = SWAP;
      if (swap > 0) {
        if (swap > SWAP / 2 && swap - dt <= SWAP / 2 && next !== now) [now, t] = [next, 0];
        swap = Math.max(0, swap - dt);
      }
      glad = Math.max(0, glad - dt);
      // every so often he looks up at the student, and when a step is done he is glad
      const up = t % 7.4 > 6.3;
      const pose = workPose(now, t);
      if (up || glad > 0) Object.assign(pose, { yaw: 0.12, nod: glad > 0 ? -0.08 + Math.sin(t * 16) * 0.05 : 0, gx: 0.05, gy: 0 });
      if (up) Object.assign(pose, { nfy: Math.min(pose.nfy, -24), smile: 0.9 });
      actor.shape = pose;
      actor.tight = true;
      actor.face = glad > 0 ? "happy" : "calm";
      actor.step(dt);
      paint();
    };
    frame = requestAnimationFrame((at) => {
      coat = coatOf(canvas);
      wood = getComputedStyle(canvas).getPropertyValue("--desk").trim() || coat.light;
      if (!still) {
        last = at;
        return tick(at);
      }
      swap = 0;
      redraw.current = () => {
        [now, piled] = [want.current.tool, want.current.done];
        actor.now = workPose(now, 0.4);
        paint();
      };
      redraw.current();
    });
    return () => {
      cancelAnimationFrame(frame);
      redraw.current = () => {};
    };
  }, [look, size]);

  return <canvas ref={ref} data-fox aria-hidden style={{ width: (WIDE * size) / 100, height: (HIGH * size) / 100 }} />;
}
