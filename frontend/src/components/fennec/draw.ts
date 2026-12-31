/**
 * Draws فطن from a pose. Nothing here is a picture: the back, the neck and the
 * skull's root are one smooth tube, so his neck cannot come apart from him, and
 * the head is a ball whose features turn with it, with the ears set behind.
 */
import { bend, type Pose } from "@/lib/fennec-pose";

export interface Coat {
  fur: string;
  deep: string;
  light: string;
  far: string;
  ear: string;
  earDeep: string;
  shade: string;
  muzzle: string;
  dark: string;
  tip: string;
}

type P = [number, number];
type G = CanvasRenderingContext2D;

/** Colours of the look he is standing in (globals.css, --fox-*). */
export function coatOf(el: Element): Coat {
  const s = getComputedStyle(el);
  const v = (n: string) => s.getPropertyValue(`--fox-${n}`).trim();
  return { fur: v("fur"), deep: v("fur-deep"), light: v("fur-light"), far: v("fur-far"), ear: v("ear"), earDeep: v("ear-deep"), shade: v("shade"), muzzle: v("muzzle"), dark: v("dark"), tip: v("tip") };
}

/** A curve through the points, with a thickness at each. */
function sample(points: P[], radii: number[], per = 7): [P, number][] {
  const out: [P, number][] = [];
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let n = i ? 1 : 0; n <= per; n++) {
      const t = n / per;
      const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      const e = t * t * (3 - 2 * t);
      out.push([[f(0), f(1)], radii[i] + (radii[i + 1] - radii[i]) * e]);
    }
  }
  return out;
}

/** The outline of that curve. */
function tube(points: P[], radii: number[], per?: number): Path2D {
  const s = sample(points, radii, per);
  const path = new Path2D();
  const left: P[] = [];
  const right: P[] = [];
  s.forEach(([p, r], i) => {
    const a = s[Math.max(0, i - 1)][0];
    const b = s[Math.min(s.length - 1, i + 1)][0];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / d;
    const ny = (b[0] - a[0]) / d;
    left.push([p[0] + nx * r, p[1] + ny * r]);
    right.push([p[0] - nx * r, p[1] - ny * r]);
  });
  const all = [...left, ...right.reverse()];
  path.moveTo(...all[0]);
  for (let i = 1; i <= all.length; i++) {
    const p = all[i % all.length];
    const q = all[(i + 1) % all.length];
    path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  path.closePath();
  // round ends, wound the same way as the outline, or the overlap would be a hole
  const area = all.reduce((sum, p, i) => sum + p[0] * all[(i + 1) % all.length][1] - all[(i + 1) % all.length][0] * p[1], 0);
  for (const [p, r] of [s[0], s[s.length - 1]]) {
    path.moveTo(p[0] + r, p[1]);
    path.arc(p[0], p[1], r, 0, Math.PI * 2, area < 0);
  }
  return path;
}

function gradient(g: G, y0: number, y1: number, a: string, b: string) {
  const l = g.createLinearGradient(0, y0, 0, y1);
  l.addColorStop(0, a);
  l.addColorStop(1, b);
  return l;
}

function leg(g: G, coat: Coat, points: P[], radii: number[], far: boolean) {
  const path = tube(points, radii, 6);
  const top = points[0][1] - radii[0];
  g.fillStyle = far ? coat.far : gradient(g, top, top + 34, coat.fur, coat.deep);
  g.fill(path);
  // the sock: only the end of the limb, fading up along it
  const [from, to] = [points[points.length - 3], points[points.length - 2]];
  const l = g.createLinearGradient(from[0], from[1], to[0], to[1]);
  l.addColorStop(0.15, `${coat.shade}00`);
  l.addColorStop(0.85, coat.shade);
  g.globalAlpha = far ? 0.8 : 0.92;
  g.fillStyle = l;
  g.fill(tube(points.slice(-3), radii.slice(-3).map((n) => n + 0.15), 6));
  g.globalAlpha = 1;
}

/** The head's ball, in the units of the brand mark. */
const R = 86;
const K = 0.236;

/** How thick the tail is along its length. */
const BRUSH = [3.4, 4.6, 6.4, 7.9, 8.5, 7.8, 5.4, 1.4];

export function drawFox(g: G, from: Pose, coat: Coat, t = 0) {
  // turning round, his length shortens towards us while his head comes about: a
  // body turning, not a picture being flipped
  const q = Math.max(0.16, Math.min(1, from.side));
  const p = q === 1 ? from : { ...from, hx: from.hx * q, cx: from.cx * q, nx: from.nx * q, nfx: from.nfx * q + (1 - q) * 4, ffx: from.ffx * q - (1 - q) * 4, nhx: from.nhx * q + (1 - q) * 6, fhx: from.fhx * q - (1 - q) * 6, yaw: from.yaw * q };
  g.save();
  g.translate(0, p.lift);
  if (p.spin) {
    g.translate(0, -30);
    g.rotate(p.spin);
    g.translate(0, 30);
  }
  g.scale(1 - p.stretch * 0.6, 1 + p.stretch);
  const breath = Math.sin(t * 2.2) * 0.35;
  const hip: P = [p.hx, p.hy];
  const chest: P = [p.cx, p.cy - breath * 0.5];
  const head: P = [p.cx + p.nx, p.cy + p.ny - breath];

  // ── tail, behind everything (over his paws when it comes round) ──
  const spine: P[] = [];
  let [x, y] = [hip[0] - 6 * q, hip[1] - 2.5];
  let a = p.tail;
  spine.push([x, y]);
  for (let i = 0; i < 7; i++) {
    a += p.curl + Math.sin(t * 1.7 - i * 0.55) * 0.028 * (i + 1);
    x -= Math.cos(a) * 6.4 * q;
    y -= Math.sin(a) * 6.4;
    // it lies on the ground, not in it
    if (!p.lift && !p.spin) y = Math.min(y, -BRUSH[i + 1]);
    spine.push([x, y]);
  }
  const tail = tube(spine, BRUSH);
  const paintTail = () => {
    const [tx, ty] = spine[7];
    const [mx, my] = spine[4];
    const l = g.createLinearGradient(spine[0][0], spine[0][1], tx, ty);
    l.addColorStop(0, coat.deep);
    l.addColorStop(0.5, coat.fur);
    l.addColorStop(0.84, coat.tip);
    l.addColorStop(1, coat.tip);
    g.fillStyle = Math.hypot(tx - spine[0][0], ty - spine[0][1]) > 14 ? l : coat.fur;
    g.fill(tail);
    // the brush's own light
    g.save();
    g.clip(tail);
    g.globalAlpha = 0.28;
    g.strokeStyle = coat.light;
    g.lineWidth = 3.4;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(spine[1][0], spine[1][1] - 3);
    g.quadraticCurveTo(mx, my - 6.5, spine[6][0], spine[6][1] - 3);
    g.stroke();
    g.restore();
  };
  const round = p.curl < -0.25 && p.tail < 0;
  if (!round) paintTail();

  // ── far legs ──
  const front = (px: number, py: number): P[] => {
    const s: P = [chest[0] + 1.5, chest[1] + 4];
    const e = bend(s[0], s[1], px, py - 3, 13.8, 14.6, 1);
    e[1] = Math.min(e[1], Math.max(py, 0) - 4.6);
    return [s, e, [px - 0.6 * q, py - 4.2], [px + 1.8 * q, py - 2.7]];
  };
  const hind = (px: number, py: number): P[] => {
    const s: P = [hip[0] + 1, hip[1] + 1.5];
    const hock: P = [px - 4.4 * q, py - 9.6];
    const k = bend(s[0], s[1], hock[0], hock[1], 12.4, 12.6, -1);
    k[1] = Math.min(k[1], Math.max(py, 0) - 6);
    return [s, k, hock, [px - 1.2 * q, py - 3.2], [px + 1.8 * q, py - 2.7]];
  };
  const FRONT = [6, 4, 2.9, 2.7];
  const HIND = [8.2, 5.4, 2.9, 2.8, 2.7];
  leg(g, coat, hind(p.fhx, p.fhy), HIND, true);
  leg(g, coat, front(p.ffx, p.ffy), FRONT, true);

  // ── back, neck and the root of the skull: one tube ──
  const back = Math.hypot(chest[0] - hip[0], chest[1] - hip[1]);
  const mid: P = [(hip[0] + chest[0]) / 2, (hip[1] + chest[1]) / 2 + Math.max(0, 26 - back) * -0.25];
  const root: P = [head[0] - 3.2 * Math.max(0.2, Math.sin(p.yaw)) - 0.8, head[1] + 7.5];
  const nape: P = [chest[0] + (root[0] - chest[0]) * 0.46 + 0.6, chest[1] + (root[1] - chest[1]) * 0.5];
  const trunk: P[] = [[hip[0] - 1, hip[1]], mid, chest, nape, root];
  const body = tube(trunk, [11, 10.6, 11.8, 9, 8.4], 9);
  g.fillStyle = gradient(g, Math.min(hip[1], chest[1]) - 14, Math.max(hip[1], chest[1]) + 13, coat.fur, coat.deep);
  g.fill(body);
  // the white under him, from the belly up his throat
  g.save();
  g.clip(body);
  const s = sample(trunk, [1, 1, 1, 1, 1], 9);
  const under: P[] = [];
  const thick: number[] = [];
  for (let i = 12; i < s.length; i += 4) {
    const [q] = s[i];
    const [r] = s[Math.max(0, i - 1)];
    const d = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1;
    const k = (i - 12) / (s.length - 13);
    const off = 11.5 - 3 * k;
    under.push([q[0] - ((q[1] - r[1]) / d) * off, q[1] + ((q[0] - r[0]) / d) * off]);
    thick.push(2 + 7 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.62)));
  }
  g.fillStyle = coat.muzzle;
  g.fill(tube(under, thick, 5));
  // soft light along the back
  g.globalAlpha = 0.3;
  g.strokeStyle = coat.light;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(hip[0] - 10, hip[1] - 5);
  g.quadraticCurveTo(mid[0], mid[1] - 13, chest[0] - 7, chest[1] - 11);
  g.stroke();
  // under the chin it is darker
  g.globalAlpha = 0.24;
  g.fillStyle = coat.shade;
  g.beginPath();
  g.ellipse(head[0], head[1] + 11, 15, 7.5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // ── near legs, each lifted off the body by a soft edge ──
  const near = (points: P[], radii: number[]) => {
    g.save();
    g.clip(body);
    g.globalAlpha = 0.3;
    g.fillStyle = coat.shade;
    g.fill(tube(points.map(([px, py], i) => [px - (i < 2 ? 0.9 : 0), py - (i < 2 ? 0.5 : 0)] as P), radii.map((r, i) => r + (i < 2 ? 0.9 : 0)), 6));
    g.restore();
    leg(g, coat, points, radii, false);
  };
  const arm = front(p.nfx, p.nfy);
  // an arm held out in front goes over the head; otherwise under it
  const over = p.nfy < -18;
  near(hind(p.nhx, p.nhy), HIND);
  if (!over) near(arm, FRONT);
  if (round) paintTail();

  drawHead(g, p, coat, head);
  if (over) near(arm, FRONT);
  g.restore();
}

export function drawHead(g: G, p: Pose, coat: Coat, at: P) {
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  g.save();
  g.translate(at[0], at[1]);
  g.rotate(p.tilt + p.nod * 0.5);
  g.scale(K, K);
  const nodY = p.nod * 46;
  // a point of the face, carried round the ball
  const wrapX = (x: number) => R * Math.sin(Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, x / R))) + p.yaw)));
  const turn = (x: number, y: number): P => [wrapX(x), y + nodY];
  // and a point off it, `z` out in front of his face: the snout is a real cone,
  // so the nose, the lips and the chin turn together and never leave the cheek
  const out = (x: number, y: number, z: number): P => [x * cos + z * sin, y + nodY * (0.6 + z * 0.006)];

  // ── ears: rooted behind the skull, so a turned head shows them at its back ──
  const ear = (side: -1 | 1) => {
    const far = side === 1 ? p.yaw > 0 : p.yaw < 0;
    const back = side === 1 ? p.earF : p.earN;
    const bx = side * 43 * cos - 34 * sin;
    g.save();
    g.translate(bx, -30 + nodY * -0.25);
    // laid back, an ear goes out and down behind him
    // facing us they fall to the sides; turned, both go back along his neck
    const w = Math.min(1, Math.abs(sin) / 0.45);
    g.rotate(side * (back * 0.95 * (1 - w) + p.spread * 0.4 + 0.06) - sin * 0.2 - Math.sign(sin) * back * w * (far ? 0.86 : 1.02));
    g.scale(side * (far ? 0.72 + 0.28 * cos : 0.9 + 0.1 * cos) * 1.14, 1 - back * 0.14);
    g.beginPath();
    g.moveTo(31, 22);
    g.bezierCurveTo(68, -22, 74, -78, 55, -119);
    g.bezierCurveTo(52, -127, 43, -128, 37, -122);
    g.bezierCurveTo(-4, -90, -31, -48, -31, 6);
    g.quadraticCurveTo(0, 34, 31, 22);
    g.fillStyle = gradient(g, -126, 24, far ? coat.deep : coat.light, far ? coat.far : coat.fur);
    g.fill();
    g.beginPath();
    g.moveTo(17, 8);
    g.bezierCurveTo(47, -26, 53, -68, 44, -99);
    g.bezierCurveTo(42, -104, 38, -104, 35, -101);
    g.bezierCurveTo(4, -74, -14, -42, -16, 0);
    g.quadraticCurveTo(0, 14, 17, 8);
    g.fillStyle = gradient(g, -102, 10, coat.ear, coat.earDeep);
    g.fill();
    // the fold at its inner edge
    g.beginPath();
    g.moveTo(44, -99);
    g.bezierCurveTo(42, -104, 38, -104, 35, -101);
    g.bezierCurveTo(4, -74, -14, -42, -16, 0);
    g.lineTo(-2, 8);
    g.bezierCurveTo(2, -32, 18, -66, 44, -99);
    g.globalAlpha = 0.3;
    g.fillStyle = coat.shade;
    g.fill();
    g.restore();
  };
  if (p.yaw >= 0) {
    ear(1);
    ear(-1);
  } else {
    ear(-1);
    ear(1);
  }

  // ── skull ──
  const w = Math.sqrt(cos * cos + 0.86 * sin * sin);
  const tuft = (side: number) => side * (86 - Math.max(0, side * -sin) * 6) * w;
  const skull = new Path2D();
  skull.moveTo(0, -63);
  skull.bezierCurveTo(50 * w, -63, 80 * w, -37, tuft(1), 0);
  skull.bezierCurveTo(tuft(1) + 4, 17, 68 * w, 27, 47 * w, 42);
  skull.bezierCurveTo(30 * w, 54, 13 * w, 66, 6 * sin, 66);
  skull.bezierCurveTo(-13 * w, 66, -30 * w, 54, -47 * w, 42);
  skull.bezierCurveTo(-68 * w, 27, tuft(-1) - 4, 17, tuft(-1), 0);
  skull.bezierCurveTo(-80 * w, -37, -50 * w, -63, 0, -63);
  const gape = Math.max(0, p.open);
  const muzzle = tube([out(0, 27, 40), out(0, 27, 62), out(0, 27, 82), out(0, 25, 97)], [25, 24, 19.5, 12.5], 8);
  const jaw = tube([out(0, 36, 40), out(0, 39 + gape * 7, 62), out(0, 41 + gape * 14, 82)], [25, 19, 10], 8);
  g.fillStyle = gradient(g, -64, 60, coat.light, coat.fur);
  g.fill(skull);
  // the mask
  g.save();
  g.clip(skull);
  g.beginPath();
  g.moveTo(...turn(-86, 5));
  const c = (a: P, b: P, d: P) => g.bezierCurveTo(...turn(...a), ...turn(...b), ...turn(...d));
  c([-76, 20], [-56, 27], [-38, 24]);
  c([-18, 22], [-12, 7], [0, 7]);
  c([12, 7], [18, 22], [38, 24]);
  c([56, 27], [76, 20], [86, 5]);
  g.lineTo(140, 5);
  g.lineTo(140, 90);
  g.lineTo(-140, 90);
  g.lineTo(-140, 5);
  g.fillStyle = coat.muzzle;
  g.fill();
  g.restore();
  // its white goes to the very edge, or the fur under it shows as a hair of blue
  g.save();
  g.beginPath();
  g.rect(-140, 26, 280, 80);
  g.clip();
  g.strokeStyle = coat.muzzle;
  g.lineWidth = 2;
  g.stroke(skull);
  g.clip(skull);
  // the cheek turned away from the light
  g.globalAlpha = 0.16;
  g.fillStyle = coat.shade;
  g.beginPath();
  g.ellipse(0, 78, 96, 30, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // what of the snout stands out past his cheek
  g.fillStyle = coat.muzzle;
  g.fill(jaw);
  g.fill(muzzle);
  // the bridge: his own fur, running down from between the eyes to the nose
  const show = Math.min(1, Math.abs(sin) * 1.7);
  if (show > 0.05) {
    g.fillStyle = gradient(g, -64, 60, coat.light, coat.fur);
    g.fill(tube([out(0, -8, 66), out(0, 3, 80), out(0, 11, 92), out(0, 16, 101)], [15 * show, 11.5 * show, 7.5 * show, 3.5 * show], 7));
  }

  // ── eyes, never past the edge of his face ──
  g.save();
  g.clip(skull);
  for (const side of p.yaw >= 0 ? [1, -1] : [-1, 1]) {
    const az = Math.asin(34 / R) * side + p.yaw;
    const squeeze = Math.cos(az);
    if (squeeze < 0.12) continue;
    const ex = R * Math.sin(az) * 0.99;
    const ey = -4 + nodY;
    const rx = 16 * (0.3 + 0.7 * squeeze);
    const ry = 19;
    g.save();
    g.translate(ex, ey);
    const shut = p.lid < 0.16;
    if (shut) {
      g.strokeStyle = coat.dark;
      g.lineWidth = 5.5;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(-rx * 0.92, 2);
      g.quadraticCurveTo(0, 14, rx * 0.92, 2);
      g.stroke();
      g.restore();
      continue;
    }
    if (p.low > 0.6) {
      // a laughing eye
      g.strokeStyle = coat.dark;
      g.lineWidth = 6;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(-rx, 5);
      g.quadraticCurveTo(0, -17, rx, 5);
      g.stroke();
      g.restore();
      continue;
    }
    const eye = new Path2D();
    eye.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = "#fff";
    g.fill(eye);
    g.clip(eye);
    const size = p.pupil;
    const px = p.gx * 5.5 * squeeze + 1.5 * sin;
    const py = p.gy * 6;
    const iris = g.createLinearGradient(0, -14, 0, 16);
    iris.addColorStop(0, coat.dark);
    iris.addColorStop(0.62, coat.dark);
    iris.addColorStop(1, coat.earDeep);
    g.fillStyle = iris;
    g.beginPath();
    g.ellipse(px, py + 1, 12.4 * size * (0.35 + 0.65 * squeeze), 15.4 * size, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(px + 4 * squeeze, py - 6, 4.4 * squeeze, 4.8, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.65;
    g.beginPath();
    g.arc(px - 4 * squeeze, py + 7, 2.2, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // lids: how open, and what the brow says
    g.fillStyle = coat.fur;
    const drop = -ry + (1 - p.lid) * ry * 2;
    const slant = p.brow * 9 * side;
    g.beginPath();
    g.moveTo(-rx - 3, -40);
    g.lineTo(rx + 3, -40);
    g.lineTo(rx + 3, drop - slant + Math.abs(p.brow) * 5);
    g.quadraticCurveTo(0, drop - 5 + Math.abs(p.brow) * 5, -rx - 3, drop + slant + Math.abs(p.brow) * 5);
    g.fill();
    if (p.low > 0.02) {
      g.fillStyle = coat.muzzle;
      g.beginPath();
      g.ellipse(0, ry * 2 - p.low * 16, rx * 1.7, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  g.restore();

  // ── lips: from under the nose back along the snout to the cheeks ──
  const way = sin >= 0 ? 1 : -1;
  const up = p.smile * 7;
  const mid = out(0, 38, 96);
  const near = out(-way * 21, 41 - up, 74);
  const far = out(way * 21, 41 - up, 74);
  // the far corner goes out of sight behind the snout as he turns
  if ((far[0] - mid[0]) * way < 0) far[0] = mid[0];
  const reach = Math.abs(far[0] - mid[0]) / 21;
  far[1] = mid[1] + (far[1] - mid[1]) * reach;
  const chin = out(0, 41 + 19 * gape, 86);
  if (gape > 0.1) {
    const inside = new Path2D();
    inside.moveTo(...near);
    inside.quadraticCurveTo((near[0] + mid[0]) / 2, mid[1] + 3, ...mid);
    inside.quadraticCurveTo((far[0] + mid[0]) / 2, mid[1] + 3 * reach, ...far);
    inside.quadraticCurveTo(far[0] + (chin[0] - far[0]) * 0.25, chin[1] - 1, chin[0], chin[1]);
    inside.quadraticCurveTo(near[0] + (chin[0] - near[0]) * 0.2, chin[1] - 1, ...near);
    g.save();
    g.fillStyle = coat.dark;
    g.fill(inside);
    g.clip(inside);
    g.fillStyle = "#ff7f93";
    g.beginPath();
    g.ellipse(chin[0] - way * 3 * Math.abs(sin), chin[1] + 1, 11 * (0.7 + 0.3 * cos), 4 + 8 * gape, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.strokeStyle = coat.dark;
  g.lineWidth = 3.8;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(...near);
  g.quadraticCurveTo((near[0] + mid[0]) / 2, mid[1] + 4 + up * 0.25, ...mid);
  if (reach > 0.06) g.quadraticCurveTo((far[0] + mid[0]) / 2, mid[1] + (4 + up * 0.25) * reach, ...far);
  g.moveTo(...mid);
  g.lineTo(...out(0, 27, 103));
  g.stroke();

  // ── nose, on the very tip ──
  const [nx, ny] = out(0, 20, 106);
  const nw = 0.7 + 0.3 * cos;
  g.fillStyle = coat.dark;
  g.beginPath();
  g.moveTo(nx - 10 * nw, ny - 2);
  g.bezierCurveTo(nx - 9 * nw, ny - 8, nx + 9 * nw, ny - 8, nx + 10 * nw, ny - 2);
  g.bezierCurveTo(nx + 10 * nw, ny + 4, nx + 4 * nw, ny + 9, nx, ny + 9);
  g.bezierCurveTo(nx - 4 * nw, ny + 9, nx - 10 * nw, ny + 4, nx - 10 * nw, ny - 2);
  g.fill();
  g.globalAlpha = 0.5;
  g.fillStyle = "#fff";
  g.beginPath();
  g.ellipse(nx + 2 * nw, ny - 3, 3.4 * nw, 1.5, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.restore();
}
