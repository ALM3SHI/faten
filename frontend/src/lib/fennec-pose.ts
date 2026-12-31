/**
 * فطن's body as numbers. A pose says where his hips, chest, head and paws are,
 * which way he looks and what his face does; draw.ts turns it into a picture
 * and actor.ts moves between poses. Units: he is 100 tall from paws to ear
 * tips, stands on y = 0 with y down, and faces right.
 */
export const TALL = 100;

const REST = {
  // the spine: hips, chest, and the head from the chest
  hx: -19, hy: -28, cx: 11, cy: -30.5, nx: 12, ny: -28,
  /** Head: turned (0 faces us, + the way he walks), nodded (+ down), tilted. */
  yaw: 0.62, nod: 0, tilt: 0,
  // paws: near front, far front, near hind, far hind
  nfx: 12, nfy: 0, ffx: 17, ffy: 0, nhx: -22, nhy: 0, fhx: -16, fhy: 0,
  /** Tail: its angle at the root (0 straight back, + up) and how it bends on. */
  tail: 0.1, curl: 0.1,
  /** Ears, near and far: 0 up, + laid back; their spread. */
  earN: 0, earF: 0, spread: 0,
  /** Eyes: how open, the lower lid of a smile, brows (− worried, + firm), the pupils. */
  lid: 1, low: 0, brow: 0, pupil: 1, gx: 0, gy: 0,
  /** Mouth: its corners, and how open. */
  smile: 0.35, open: 0,
  /** The whole of him: height off the ground, turning over, stretch (+ tall). */
  lift: 0, spin: 0, stretch: 0,
  /** How much of his length shows: 1 from the side, near 0 while he turns round. */
  side: 1,
};
export type Pose = typeof REST;
export type Joint = keyof Pose;
export const JOINTS = Object.keys(REST) as Joint[];

const pose = (p: Partial<Pose>): Pose => ({ ...REST, ...p });

export const POSES = {
  stand: pose({}),
  sit: pose({ hx: -9, hy: -12.5, cx: 5, cy: -34, nx: 5, ny: -28, yaw: 0.35, nfx: 11, ffx: 15, nhx: 1, fhx: 5, tail: -0.5, curl: 0.15 }),
  /** Curled up, his tail over his paws. */
  sleep: pose({ hx: -13, hy: -11.5, cx: 9, cy: -12, nx: 8, ny: -5.5, yaw: 0.45, nod: 0.1, tilt: 0.12, nfx: 20, ffx: 24, nhx: -3, fhx: 1, tail: -0.9, curl: -0.5, earN: 0.85, earF: 0.7, lid: 0, smile: 0.4 }),
  /** Down on his chest, head up: watching something for a while. */
  lie: pose({ hx: -17, hy: -11.5, cx: 9, cy: -13, nx: 9, ny: -27, yaw: 0.4, nfx: 25, ffx: 29, nhx: -8, fhx: -4, tail: -0.12, curl: 0.05 }),
  /** Front low, tail up: play. */
  bow: pose({ hx: -18, hy: -31, cx: 11, cy: -15, nx: 14, ny: -18, yaw: 0.35, nfx: 28, ffx: 32, nhx: -21, fhx: -15, tail: 0.95, curl: 0.18, earN: -0.1, earF: -0.1, smile: 1, open: 0.6 }),
  /** Stopping hard: weight back, arms braced. */
  skid: pose({ hx: -20, hy: -20, cx: 7, cy: -28, nx: 9, ny: -28, nod: -0.06, nfx: 25, ffx: 30, nhx: -12, fhx: -6, tail: 0.75, curl: 0.12, earN: -0.15, earF: -0.1, spread: 0.2 }),
  /** In the middle of a leap: legs drawn up. */
  tuck: pose({ hx: -15, hy: -28, cx: 11, cy: -33, nx: 13, ny: -23, nfx: 23, nfy: -19, ffx: 27, ffy: -23, nhx: -12, nhy: -11, fhx: -6, fhy: -9, tail: 0.35, curl: 0.12, earN: 0.45, earF: 0.4 }),
  /** Coming down: arms out for the ground. */
  reach: pose({ hx: -20, hy: -35, cx: 11, cy: -31, nx: 14, ny: -21, nod: 0.12, nfx: 25, nfy: -3, ffx: 30, ffy: -7, nhx: -33, nhy: -20, fhx: -27, fhy: -16, tail: 0.95, curl: 0.1, earN: 0.1, earF: 0.05 }),
  /** Looking up at what he is about to climb. */
  lookUp: pose({ hx: -18, hy: -23, cx: 10, cy: -31, nx: 6, ny: -29, nod: -0.42, yaw: 0.5, tail: -0.15, curl: 0.16, earN: -0.1, earF: -0.1 }),
  /** Looking over an edge before he goes down it. */
  lookOver: pose({ hx: -19, hy: -29, cx: 12, cy: -21, nx: 18, ny: -13, nod: 0.45, nfx: 18, ffx: 21, tail: 0.85, curl: 0.14, earN: -0.12, earF: -0.12 }),
  // On a wall, in its own terms: his feet on it, «ahead» is up it.
  /** Just caught it: spread flat, hanging by his arms. */
  cling: pose({ hx: -17, hy: -15, cx: 12, cy: -16, nx: 14, ny: -13, nod: -0.12, nfx: 31, ffx: 36, nhx: -14, fhx: -8, tail: -0.12, curl: -0.05, earN: 0.3, earF: 0.25, pupil: 0.85, stretch: -0.05 }),
  /** Down it head first, arms braced, sliding. */
  slide: pose({ hx: -18, hy: -21, cx: 10, cy: -15, nx: 14, ny: -15, nod: -0.1, nfx: 28, ffx: 33, nhx: -15, fhx: -8, tail: 0.9, curl: 0.16, earN: 0.55, earF: 0.5, pupil: 0.85, smile: 0.9, open: 0.35 }),
  /** Arms over the top edge, chin on it, legs still hanging. */
  hang: pose({ hx: -24, hy: -13, cx: 6, cy: -13, nx: 14, ny: -15, nod: -0.05, nfx: 26, nfy: 7, ffx: 29, ffy: 9, nhx: -26, fhx: -18, nhy: -2, tail: -0.2, curl: -0.04, earN: -0.1, earF: -0.1 }),
  /** Hauling himself over it: chest up, one leg coming. */
  haul: pose({ hx: -15, hy: -16, cx: 13, cy: -21, nx: 14, ny: -22, nfx: 19, ffx: 25, nhx: 2, nhy: -8, fhx: -20, fhy: -3, tail: 0.5, curl: 0.12, earN: 0.2, earF: 0.15 }),
  /** Before a jump. */
  crouch: pose({ hx: -17, hy: -18, cx: 11, cy: -19, nx: 13, ny: -22, nod: 0.05, tail: -0.05, curl: 0.1, earN: 0.35, earF: 0.3 }),
  leap: pose({ hx: -18, hy: -30, cx: 13, cy: -36, nx: 15, ny: -22, nfx: 36, nfy: -30, ffx: 38, ffy: -36, nhx: -42, nhy: -10, fhx: -38, fhy: -5, tail: 0.0, curl: 0.05, earN: 0.7, earF: 0.6, open: 0.35, smile: 0.7 }),
  land: pose({ hx: -17, hy: -20, cx: 11, cy: -16, nx: 13, ny: -22, nfx: 19, ffx: 24, tail: 0.8, curl: 0.1, earN: 0.5, earF: 0.45, stretch: -0.06 }),
  /** Sitting tall, one paw out towards what he means. */
  point: pose({ hx: -9, hy: -12.5, cx: 5, cy: -34.5, nx: 6, ny: -28, yaw: 0.5, nfx: 33, nfy: -33, ffx: 13, nhx: 1, fhx: 5, tail: 0.12, curl: 0.06, earN: -0.08, earF: -0.08, smile: 0.7 }),
  /** The same, at something under him. */
  pointDown: pose({ hx: -18, hy: -30, cx: 10, cy: -25, nx: 15, ny: -20, yaw: 0.45, nod: 0.3, nfx: 25, nfy: 3, ffx: 13, tail: 0.75, curl: 0.15, earN: -0.05, earF: -0.05, smile: 0.7 }),
  /** Seated at his desk, both paws on it (components/fennec/desk.ts moves them). */
  desk: pose({ hx: -7, hy: -13, cx: 8, cy: -34, nx: 6, ny: -26, yaw: 0.52, nod: 0.12, nfx: 32, nfy: -23, ffx: 39, ffy: -23.6, nhx: 2, fhx: 7, tail: 0.18, curl: 0.12, earN: -0.06, earF: -0.06, smile: 0.55 }),
  wave: pose({ hx: -9, hy: -12.5, cx: 5, cy: -34.5, nx: 4, ny: -28, yaw: 0.05, tilt: 0.1, nfx: 28, nfy: -50, ffx: 13, nhx: 1, fhx: 5, tail: 0.25, curl: 0.12, smile: 1, open: 0.45 }),
  /** Held up by the scruff. */
  held: pose({ hx: -7, hy: -14, cx: 0, cy: -40, nx: 6, ny: -24, yaw: 0.2, nod: 0.05, nfx: 14, nfy: -20, ffx: 19, ffy: -23, nhx: -2, nhy: 8, fhx: 6, fhy: 6, tail: -1.1, curl: -0.05, earN: 0.75, earF: 0.7, pupil: 0.7, smile: -0.5, brow: -0.5 }),
  /** Turning over in the air. */
  tumble: pose({ hx: -13, hy: -26, cx: 9, cy: -28, nx: 10, ny: -17, yaw: 0.3, nfx: 20, nfy: -12, ffx: 24, ffy: -17, nhx: -14, nhy: -6, fhx: -8, fhy: -4, tail: 0.5, curl: -0.5, earN: 1, earF: 0.95, pupil: 0.55, smile: -0.4, open: 0.5 }),
  shake: pose({ yaw: 0.4, cy: -28, earN: 0.4, earF: 0.4, lid: 0.05, tail: 0.3 }),
  /** Head under the page's edge: only looking over it. */
  peek: pose({ hx: -8, hy: -10, cx: 0, cy: -26, nx: 0, ny: -28, yaw: 0, nfx: -13, nfy: -26, ffx: 13, ffy: -26, nhx: -6, fhx: 6, earN: 0.05, earF: 0.05 }),
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

export type Face = "calm" | "listen" | "think" | "happy" | "proud" | "sleepy" | "worried" | "surprised" | "firm" | "love";
/** What a feeling adds to whatever pose he is in. */
export const FACES: Record<Face, Partial<Pose>> = {
  calm: {},
  listen: { earN: -0.16, earF: -0.16, pupil: 1.08, smile: 0.5 },
  think: { earN: 0.05, earF: 0.75, tilt: -0.13, gx: 0.6, gy: -0.8, smile: 0.05, lid: 0.8, brow: 0.25 },
  happy: { low: 0.75, smile: 1, earN: 0.12, earF: 0.12 },
  proud: { low: 0.55, smile: 1, open: 0.8, earN: -0.12, earF: -0.12, nod: -0.12 },
  sleepy: { lid: 0.66, low: 0.12, earN: 0.4, earF: 0.35, smile: 0.6 },
  worried: { brow: -1, earN: 0.62, earF: 0.55, smile: -0.55, pupil: 1.05 },
  surprised: { pupil: 0.62, earN: -0.25, earF: -0.25, open: 0.55, smile: 0 },
  firm: { brow: 0.9, lid: 0.86, smile: 0.1, earN: -0.05, earF: -0.05 },
  love: { low: 0.4, pupil: 1.16, smile: 1, tilt: 0.12, earN: 0.2, earF: 0.2 },
};

/** A pose with a feeling on its face. A shut eye stays shut. */
export function withFace(base: Pose, face: Face): Pose {
  const add = FACES[face];
  const out = { ...base };
  for (const j of Object.keys(add) as Joint[]) {
    const v = add[j] as number;
    if (j === "lid" || j === "pupil") out[j] = base[j] * v;
    else if (j === "smile" || j === "open" || j === "low" || j === "brow" || j === "gx" || j === "gy") out[j] = v;
    else out[j] = base[j] + v;
  }
  return out;
}

const TAU = Math.PI * 2;
const wrap = (n: number) => ((n % 1) + 1) % 1;

export interface Gait {
  /** Ground covered in one full stride. */
  length: number;
  /** Part of the stride each paw is down. */
  stance: number;
  step: number;
  bob: number;
  /** When each paw starts: near hind, near front, far hind, far front. */
  at: [number, number, number, number];
}
export const GAITS = {
  sneak: { length: 26, stance: 0.68, step: 5, bob: 0.5, at: [0, 0.24, 0.5, 0.74] },
  walk: { length: 38, stance: 0.62, step: 7, bob: 1.1, at: [0, 0.22, 0.5, 0.72] },
  trot: { length: 58, stance: 0.48, step: 11, bob: 2.4, at: [0, 0.5, 0.5, 0] },
  run: { length: 104, stance: 0.32, step: 15, bob: 5, at: [0, 0.52, 0.1, 0.62] },
  climb: { length: 60, stance: 0.58, step: 12, bob: 0, at: [0.62, 0, 0.12, 0.5] },
} satisfies Record<string, Gait>;
export type GaitName = keyof typeof GAITS;

/** One paw: planted it goes back exactly as fast as he goes forward, so it never slides. */
export function paw(phase: number, g: Gait): [x: number, y: number] {
  const p = wrap(phase);
  const reach = g.length * g.stance;
  if (p < g.stance) return [reach / 2 - g.length * p, 0];
  const k = (p - g.stance) / (1 - g.stance);
  const s = k * k * (3 - 2 * k);
  return [-reach / 2 + reach * s, -g.step * Math.sin(Math.PI * Math.min(1, k * 1.04)) ** 1.2];
}

/**
 * Up a wall: he reaches with one arm, then hauls. The body lengthens into the
 * reach and gathers on the pull, the hips swing after the arm that holds, and
 * the head follows the hand.
 */
function climbing(phase: number, nh: [number, number], nf: [number, number], fh: [number, number], ff: [number, number]): Pose {
  const p = { ...POSES.cling };
  const pull = Math.sin(phase * TAU * 2 - 0.5);
  const sway = Math.sin(phase * TAU);
  [p.nfx, p.nfy, p.ffx, p.ffy] = [21 + nf[0] * 1.15, nf[1], 25 + ff[0] * 1.15, ff[1]];
  [p.nhx, p.nhy, p.fhx, p.fhy] = [-17 + nh[0] * 0.8, nh[1] * 0.8, -11 + fh[0] * 0.8, fh[1] * 0.8];
  p.cx = 12 + pull * 4.8;
  p.hx = -14 - pull * 5;
  p.cy = -16.5 - Math.max(0, -pull) * 3.5;
  p.hy = -16 - Math.max(0, -pull) * 7;
  p.nx = 14 + pull * 1.5;
  p.ny = -14 + sway * 1.2;
  p.tilt = sway * 0.12;
  p.nod = -0.16 - pull * 0.05;
  // his tail hangs behind and swings against the hips
  p.tail = -0.05 + sway * 0.26;
  p.curl = Math.sin(phase * TAU - 0.9) * 0.1;
  p.earN = 0.22 - pull * 0.12;
  p.earF = 0.18 - pull * 0.12;
  p.stretch = pull * 0.02;
  p.pupil = 1;
  p.smile = 0.2;
  return p;
}

/** The body at `phase` of a stride. */
export function stride(phase: number, name: GaitName): Pose {
  const g = GAITS[name];
  const [nh, nf, fh, ff] = g.at.map((a) => paw(phase + a, g));
  if (name === "climb") return climbing(phase, nh, nf, fh, ff);
  const p = { ...POSES.stand };
  const run = name === "run";
  const beat = Math.sin(phase * TAU * (run ? 1 : 2));
  const back = Math.cos(phase * TAU);
  [p.nhx, p.nhy, p.nfx, p.nfy, p.fhx, p.fhy, p.ffx, p.ffy] = [-20 + nh[0], nh[1], 13 + nf[0], nf[1], -16 + fh[0], fh[1], 17 + ff[0], ff[1]];
  p.hy += beat * g.bob + (run ? back * 3 : 0) + (name === "sneak" ? 7 : 0);
  p.cy += beat * g.bob * 0.7 - (run ? back * 3 : 0) + (name === "sneak" ? 8 : 0);
  // a gallop folds and opens the back
  if (run) {
    p.hx += back * 3.5;
    p.cx -= back * 2;
    p.nx += 4;
    p.ny += 6;
  }
  if (name === "trot") p.nx += 1.5;
  if (name === "sneak") {
    p.ny += 8;
    p.nx += 5;
    p.earN = p.earF = 0.3;
  }
  p.ny -= Math.sin(phase * TAU * (run ? 1 : 2) + 0.9) * g.bob * 0.6;
  p.nod = Math.sin(phase * TAU * (run ? 1 : 2)) * 0.03;
  p.tail = (run ? 0.05 : name === "trot" ? 0.25 : 0.12) + Math.sin(phase * TAU + 1) * 0.12;
  p.curl = 0.08 + Math.sin(phase * TAU - 0.4) * 0.07;
  if (run) p.earN = p.earF = 0.55;
  return p;
}

/** 0 at both ends of a span, 1 between, softly. */
const hump = (t: number, from: number, to: number, edge = 0.25) => {
  const k = Math.max(0, Math.min(1, Math.min(t - from, to - t) / edge));
  return k * k * (3 - 2 * k);
};
/** Small things he does for himself, each as long as `last` seconds. */
export const ACTS = {
  /** A back foot up to the ear, quickly, eyes shut. */
  scratch: { last: 2.1, at: (t: number) => {
    const k = hump(t, 0.05, 2, 0.3);
    const beat = Math.sin(t * 46) * 4 * k;
    return mixPose(POSES.sit, pose({ hx: -8, hy: -12.5, cx: 6, cy: -32, nx: 2, ny: -26, yaw: 0.5, nod: 0.14, tilt: 0.34, nfx: 13, ffx: 18, nhx: 1 + beat * 0.5, nhy: -36 + beat, fhx: 4, tail: -0.45, curl: 0.15, earN: 0.7, lid: 0.05, smile: 0.9 }), k);
  } },
  yawn: { last: 2.4, at: (t: number) => {
    const k = hump(t, 0.1, 1.7, 0.45);
    const p = mixPose(POSES.sit, pose({ hx: -9, hy: -12.5, cx: 4, cy: -35.5, nx: 6, ny: -28, yaw: 0.6, nod: -0.4, nfx: 11, ffx: 15, nhx: 1, fhx: 5, tail: -0.5, curl: 0.15, earN: 0.6, earF: 0.55, open: 1, smile: -0.2, lid: 0.05, stretch: 0.03 }), k);
    if (t > 1.8) p.tilt = Math.sin(t * 34) * 0.12 * hump(t, 1.8, 2.35, 0.15);
    return p;
  } },
  /** Down in front, then long behind, like anyone who sat too long. */
  stretch: { last: 2.6, at: (t: number) => {
    const p = mixPose(POSES.stand, POSES.bow, hump(t, 0.05, 1.4, 0.4));
    const k = hump(t, 1.35, 2.5, 0.35);
    const long = pose({ hx: -16, hy: -29, cx: 15, cy: -33, nx: 14, ny: -26, nod: -0.25, nfx: 15, ffx: 21, nhx: -35, nhy: -2, fhx: -17, tail: 0.5, curl: 0.1, lid: 0.05, smile: 0.7, stretch: 0.02 });
    return mixPose(p, long, k);
  } },
  /** A paw to the mouth, and a few licks. */
  groom: { last: 2.7, at: (t: number) => {
    const k = hump(t, 0.05, 2.6, 0.35);
    const lick = Math.max(0, Math.sin(t * 13)) * k;
    return mixPose(POSES.sit, pose({ hx: -9, hy: -12.5, cx: 6, cy: -33, nx: 6, ny: -25, yaw: 0.55, nod: 0.24 - lick * 0.12, nfx: 25, nfy: -45 + lick * 2, ffx: 14, nhx: 1, fhx: 5, tail: -0.5, curl: 0.15, lid: 0.3, smile: 0.7, open: 0.15 + lick * 0.35, earN: 0.2, earF: 0.2 }), k);
  } },
  /** Nose to the ground, following something. */
  sniff: { last: 2.3, at: (t: number) => {
    const k = hump(t, 0.05, 2.2, 0.35);
    return mixPose(POSES.stand, pose({ hx: -19, hy: -29, cx: 11, cy: -23, nx: 19 + Math.sin(t * 2.6) * 3, ny: -10 + Math.sin(t * 15) * 0.8, yaw: 0.75, nod: 0.5, nfx: 14, ffx: 19, tail: 0.6, curl: 0.12, earN: -0.1, earF: -0.1, gy: 0.8, gx: 0.4 }), k);
  } },
  /** Up on his back feet, twice: something went well. */
  cheer: { last: 1.7, at: (t: number) => {
    const k = Math.abs(Math.sin((t / 1.7) * Math.PI * 2));
    return mixPose(POSES.crouch, pose({ hx: -6, hy: -27, cx: 3, cy: -52, nx: 3, ny: -27, yaw: 0.12, nfx: 22, nfy: -70, ffx: -14, ffy: -70, nhx: -3, fhx: 5, tail: 0.3, curl: 0.18, smile: 1, open: 0.8, low: 0.7, stretch: 0.04 }), k);
  } },
} satisfies Record<string, { last: number; at: (t: number) => Pose }>;
export type ActName = keyof typeof ACTS;

/** How fast he goes at this moment of a climb, about 1: slow while he reaches, quick on the pull. */
export const surge = (phase: number) => 0.45 + 1.1 * Math.max(0, Math.sin(phase * TAU * 2 - 1.2)) ** 0.8;

/** Through a row of poses, evenly: a leap is one motion, not two pictures. */
export function through(names: PoseName[], k: number): Pose {
  const at = Math.max(0, Math.min(0.9999, k)) * (names.length - 1);
  const i = Math.floor(at);
  const f = at - i;
  return mixPose(POSES[names[i]], POSES[names[i + 1] ?? names[i]], f * f * (3 - 2 * f));
}

export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const out = { ...a };
  for (const j of JOINTS) out[j] = a[j] + (b[j] - a[j]) * k;
  return out;
}

/** Where a two-bone limb bends, given both ends. `side` picks which way. */
export function bend(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, side: 1 | -1): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, Math.hypot(dx, dy)));
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
  const ux = dx / (Math.hypot(dx, dy) || 1);
  const uy = dy / (Math.hypot(dx, dy) || 1);
  return [ax + ux * along - uy * off, ay + uy * along + ux * off];
}
