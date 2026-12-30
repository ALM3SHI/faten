/**
 * فطن's body: a cut-out puppet. Where each part hangs, and what every joint
 * does at a moment of a stride. Only numbers here, so a walk can be tested;
 * components/fennec/perch.tsx draws it and decides where he goes.
 *
 * Units are the pixels of the drawn parts (public/fennec, facing left).
 */

/** Height of the back above the ground, to the paws. */
export const GROUND = 392;
/** From the tips of his ears to his paws. */
export const HEIGHT = 760;

export const FACES = ["calm", "half", "shut", "happy", "laugh", "curious", "surprised", "think", "sleepy", "worried", "proud", "focus"] as const;
export type Face = (typeof FACES)[number];
export type LegName = "nearFront" | "farFront" | "nearHind" | "farHind";

export interface Pose {
  /** The whole body up (−) or down (+). */
  y: number;
  /** The whole body leaning, radians. */
  pitch: number;
  /** Hip and knee of every leg; a positive hip is forward. */
  legs: Record<LegName, [hip: number, knee: number]>;
  head: number;
  headY: number;
  tail: number;
  ear: number;
}

const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const wrap = (n: number) => ((n % 1) + 1) % 1;

interface Gait {
  /** Part of a stride each paw spends on the ground. */
  stance: number;
  swing: number;
  fold: number;
  /** When each leg starts its stride. */
  offsets: Record<LegName, number>;
  bob: number;
  /** Rises and falls per stride. */
  beats: number;
}

export const WALK: Gait = { stance: 0.62, swing: 0.36, fold: 0.75, offsets: { nearHind: 0, nearFront: 0.25, farHind: 0.5, farFront: 0.75 }, bob: 5, beats: 2 };
export const RUN: Gait = { stance: 0.42, swing: 0.62, fold: 1.15, offsets: { nearHind: 0, farHind: 0.1, nearFront: 0.5, farFront: 0.6 }, bob: 16, beats: 1 };

/** One leg through a stride: straight back while it carries him, folded and forward in the air. */
export function leg(phase: number, { stance, swing, fold }: Pick<Gait, "stance" | "swing" | "fold">): [number, number] {
  const p = wrap(phase);
  if (p < stance) return [mix(swing, -swing, p / stance), 0];
  const k = (p - stance) / (1 - stance);
  return [mix(-swing, swing, ease(k)), -fold * Math.sin(Math.PI * k) ** 1.1];
}

/** How far the body travels in one stride, so a paw on the ground does not slide. */
export const strideLength = (g: Gait) => (2 * 330 * Math.sin(g.swing)) / g.stance;

export function stride(phase: number, g: Gait): Pose {
  const running = g.beats === 1;
  const wave = Math.sin(phase * TAU * g.beats);
  const at = (name: LegName) => leg(phase + g.offsets[name], name.endsWith("Hind") ? { stance: g.stance, swing: g.swing * 0.92, fold: g.fold * 0.8 } : g);
  return {
    y: wave * g.bob,
    pitch: running ? Math.cos(phase * TAU) * 0.07 : Math.sin(phase * TAU * 2 + 1) * 0.012,
    legs: { nearFront: at("nearFront"), farFront: at("farFront"), nearHind: at("nearHind"), farHind: at("farHind") },
    head: -Math.sin(phase * TAU * g.beats + 0.7) * (running ? 0.06 : 0.035),
    headY: Math.sin(phase * TAU * 2 + 0.9) * 3,
    tail: Math.sin(phase * TAU - 0.6) * (running ? 0.1 : 0.13) - (running ? 0.5 : 0.1),
    ear: Math.sin(phase * TAU * 2 - 0.9) * (running ? 0.1 : 0.05) + (running ? 0.28 : 0),
  };
}

/** Standing: he breathes and his tail is never quite still. `t` in seconds. */
export function stand(t: number): Pose {
  return {
    y: Math.sin(t * 2.1) * 1.5,
    pitch: 0,
    legs: { nearFront: [0.02, 0], farFront: [0.1, 0], nearHind: [-0.03, 0], farHind: [0.09, 0] },
    head: Math.sin(t * 0.9) * 0.02,
    headY: Math.sin(t * 2.1) * 2,
    tail: Math.sin(t * 1.4) * 0.07 - 0.04,
    ear: 0,
  };
}

/** Between two poses, so he never snaps from a walk into a stop. */
export function blend(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => mix(x, y, k);
  const legs = Object.fromEntries((Object.keys(a.legs) as LegName[]).map((n) => [n, [m(a.legs[n][0], b.legs[n][0]), m(a.legs[n][1], b.legs[n][1])]])) as Pose["legs"];
  return { y: m(a.y, b.y), pitch: m(a.pitch, b.pitch), legs, head: m(a.head, b.head), headY: m(a.headY, b.headY), tail: m(a.tail, b.tail), ear: m(a.ear, b.ear) };
}
