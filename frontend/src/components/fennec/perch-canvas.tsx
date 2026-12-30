"use client";

/**
 * The edge of a card or a picture where فطن lives. He walks in along it, stops,
 * looks about and sits down; he follows the pointer, dozes off when nothing
 * happens, and shows what just happened on the page (store/fennecStore.ts).
 *
 * Put it as the last child of a `relative` box: it lies along that box's edge.
 * It is a picture, not a control: nothing depends on it, screen readers skip
 * it, and with reduced motion he simply sits there.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { HEIGHT, RUN, WALK, blend, stand, stride, strideLength, type Face, type Pose } from "@/lib/fennec-rig";
import { useFennec, type Mood } from "@/store/fennecStore";
import { useLook } from "@/lib/look";
import { Puppet, type Hold } from "@/components/fennec/puppet";
import { fennecPicture } from "@/components/fennec/picture";

const FACE: Record<Mood, Face> = { neutral: "calm", listen: "curious", think: "think", happy: "happy", proud: "laugh", sleepy: "sleepy", worried: "worried" };
/** Seconds without a pointer or a key before he curls up. */
const DOZE = 75;

type Act = "walk" | "run" | "stop" | "sit" | "sleep" | "hop";

export default function FennecPerchCanvas({
  hold,
  from = 0.04,
  to = 0.42,
  size = 92,
  edge = "top",
  nap = false,
  idle = "neutral",
  follow = null,
  className,
}: {
  /** What he carries here: an hourglass for exams, a map for the rooms. */
  hold?: Hold;
  /** The stretch he keeps to, as parts of the width from the left: clear of the words. */
  from?: number;
  to?: number;
  /** His height in pixels, ears included. */
  size?: number;
  /** Walk on top of the box, or on the floor inside it. */
  edge?: "top" | "floor";
  /** Curl up and sleep: a break. */
  nap?: boolean;
  /** How he feels while nothing happens. */
  idle?: Mood;
  /** Something he runs after, as a part of the width from the left; none, and he keeps to his stretch. */
  follow?: number | null;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = useLook((s) => s.look);
  const resting = useRef(nap);
  const rest = useRef(idle);
  const chase = useRef(follow);
  const again = useRef<() => void>(undefined);
  useEffect(() => {
    resting.current = nap;
    rest.current = idle;
    chase.current = follow;
    again.current?.();
  }, [nap, idle, follow]);

  useEffect(() => {
    useLook.getState().sync();
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let alive = true;
    let frame = 0;
    let width = 0;
    let seen = true;
    let dpr = 1;
    // smaller on a phone, where the box is narrow
    let scale = size / HEIGHT;

    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      scale = ((width > 260 && width < 480 ? 0.86 : 1) * size) / HEIGHT;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    fit();

    void fennecPicture(look).then((img) => {
      if (!alive) return;
      const puppet = new Puppet(g, img);
      const spot = (k: number) => width * (from + (to - from) * k);
      // he walks in from the left, heading right, unless there is no motion to show
      let x = still ? spot(0.6) : -size;
      let goal = spot(0.6);
      let act: Act = still ? "sit" : "walk";
      let faceRight = true;
      let phase = 0;
      let since = 0;
      let next = 9 + Math.random() * 6;
      let blinkAt = 2.5;
      let turn = 0;
      let ear = 0;
      let flick = 0;
      let last = performance.now();
      let calm = 0;
      let pointer: { x: number; y: number } | null = null;
      let said = useFennec.getState().mood;
      let mood = said === "neutral" ? rest.current : said;
      let told = -1;
      let chasing = false;

      const go = (k: number, run = false) => {
        goal = spot(k);
        if (Math.abs(goal - x) < 24) return;
        faceRight = goal > x;
        act = run ? "run" : "walk";
        since = 0;
      };

      const paint = (t: number, dt: number) => {
        mood = said === "neutral" ? rest.current : said;
        // what hangs over him (a speech bubble, a button) goes where he goes
        if (Math.abs(x - told) > 1) {
          told = x;
          canvas.parentElement?.style.setProperty("--fennec-x", `${Math.round(x)}px`);
        }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, width, canvas.clientHeight);
        g.imageSmoothingQuality = "high";
        g.save();
        g.translate(0, canvas.clientHeight - 1);
        let face: Face = FACE[mood];
        blinkAt -= dt;
        if (blinkAt < 0.16 && (mood === "neutral" || mood === "listen")) face = blinkAt < 0.05 || blinkAt > 0.11 ? "half" : "shut";
        if (blinkAt < 0) blinkAt = 2 + Math.random() * 3.5;
        // towards the pointer when it is near, and his ears with it
        let want = 0;
        if (pointer) {
          const dx = pointer.x - x;
          const dy = pointer.y - (canvas.clientHeight - size * 0.75);
          const near = Math.hypot(dx, dy) < 420;
          if (near) want = Math.max(-0.3, Math.min(0.28, Math.atan2(dy, Math.abs(dx) + 60) * -0.5));
          if (near && act === "sit" && Math.abs(dx) > 40) faceRight = dx > 0;
        }
        turn += (want - turn) * Math.min(1, dt * 6);
        const mine = mood === "worried" ? -0.55 : mood === "sleepy" ? -0.7 : mood === "listen" ? 0.12 : mood === "proud" ? 0.1 : 0;
        ear += (mine - ear) * Math.min(1, dt * 7);
        flick = Math.max(0, flick - dt * 3.4);
        const ears = ear + Math.sin(flick * Math.PI * 2) * 0.16;

        if (act === "walk" || act === "run") {
          const gait = act === "run" ? RUN : WALK;
          const speed = act === "run" ? 3.1 : 1.05; // strides a second
          phase += dt * speed;
          const step = strideLength(gait) * scale * speed * dt;
          x += faceRight ? step : -step;
          if (faceRight ? x >= goal : x <= goal) {
            x = goal;
            act = "stop";
            since = 0;
          }
          const p = stride(phase, gait);
          puppet.walking(x, scale, faceRight, { ...p, ear: p.ear + ears }, face, hold);
        } else if (act === "stop") {
          const k = Math.min(1, since / 0.35);
          const rest: Pose = stand(t);
          const p = blend(stride(phase, WALK), rest, k);
          puppet.walking(x, scale, faceRight, { ...p, head: p.head + turn, ear: ears }, since > 0.6 && mood === "neutral" ? "curious" : face, hold);
          if (since > 2.2) act = "sit";
        } else if (act === "hop") {
          const k = since / 0.62;
          const up = Math.sin(Math.min(1, k) * Math.PI) * 130;
          puppet.walking(x, scale, faceRight, { ...stride(0.05, RUN), ear: ears }, "laugh", hold, -up);
          if (k >= 1) {
            act = "stop";
            since = 0;
          }
        } else if (act === "sleep") {
          puppet.sleeping(x, scale, faceRight, t);
        } else {
          puppet.sitting(x, scale, faceRight, t, face, turn, ears, hold);
        }
        g.restore();
      };

      if (still) {
        const draw = () => paint(1, 1);
        draw();
        const off = useFennec.subscribe((s) => {
          said = s.mood;
          draw();
        });
        cleanup.push(off, () => (again.current = undefined));
        redraw = () => {
          x = spot(0.6);
          draw();
        };
        again.current = draw;
        return;
      }

      const wake = () => {
        calm = 0;
        if (resting.current) return;
        if (act === "sleep") {
          act = "stop";
          since = 0;
        }
      };
      const move = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
        wake();
      };
      const press = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        if (Math.abs(px - x) < size * 0.6 && py > r.height - size * 1.05 && py < r.height + 6 && act !== "hop") {
          act = "hop";
          since = 0;
        }
        wake();
      };
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerdown", press, { passive: true });
      window.addEventListener("keydown", wake, { passive: true });
      cleanup.push(
        () => window.removeEventListener("pointermove", move),
        () => window.removeEventListener("pointerdown", press),
        () => window.removeEventListener("keydown", wake),
        useFennec.subscribe((s) => {
          if (s.mood === said) return;
          said = s.mood;
          wake();
          // good news makes him jump; the rest shows on his face
          if (said === "proud" && act !== "walk") {
            act = "hop";
            since = 0;
          }
        }),
      );

      const tick = (now: number) => {
        if (!alive) return;
        frame = requestAnimationFrame(tick);
        // sitting still needs few frames; walking needs them all
        const quiet = act === "sit" || act === "sleep";
        if (!seen || document.hidden || (quiet && now - last < 32)) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        since += dt;
        calm += dt;
        if (chase.current !== null) {
          const there = Math.max(size * 0.4, Math.min(width - size * 0.4, chase.current * width));
          const far = Math.abs(there - x);
          calm = 0;
          if (act === "walk" || act === "run") {
            goal = there;
            faceRight = goal > x;
            if (far > 150) act = "run";
          } else if (far > 40 && act !== "hop") {
            goal = there;
            faceRight = goal > x;
            act = far > 150 ? "run" : "walk";
            since = 0;
          }
          chasing = true;
        } else if (chasing) {
          chasing = false;
          go(0.6, true);
        }
        if (act === "sit") {
          next -= dt;
          if (next < 0) {
            next = 14 + Math.random() * 16;
            if (Math.random() < 0.45) go(Math.random());
            else flick = 1;
          }
          if (calm > DOZE || resting.current) act = "sleep";
        }
        paint(now / 1000, dt);
      };
      frame = requestAnimationFrame(tick);
      redraw = () => {
        goal = Math.min(goal, spot(1));
        if (act !== "walk" && act !== "run") x = Math.max(spot(0), Math.min(spot(1), x));
      };
    });

    const cleanup: (() => void)[] = [];
    let redraw: (() => void) | undefined;
    const resize = new ResizeObserver(() => {
      fit();
      redraw?.();
    });
    resize.observe(canvas);
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watch.observe(canvas);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      cleanup.forEach((f) => f());
    };
  }, [look, hold, from, to, size]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      data-fennec-perch
      style={{ height: Math.round(size * 1.32) }}
      className={cn("pointer-events-none absolute inset-x-0 z-10 w-full", edge === "top" ? "bottom-full" : "bottom-0", className)}
    />
  );
}
