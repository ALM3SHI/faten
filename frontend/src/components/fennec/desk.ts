/**
 * What فطن works with: a low desk and, on it, the thing the work needs. His
 * paws and the thing share one clock, so a key goes down when he presses it,
 * the line grows where his pen is, and the page turns with his paw.
 * Same units and side as the pose (lib/fennec-pose.ts): he faces right.
 */
import { POSES, type Pose } from "@/lib/fennec-pose";
import type { Coat } from "@/components/fennec/draw";

/** type: a computer. leaf: a book. write: a sheet and a pen. count: a calculator. */
export type Tool = "type" | "leaf" | "write" | "count";
type G = CanvasRenderingContext2D;

/** The desk's top, and where his seat puts him before it. */
export const TOP = -21;
const SEAT = POSES.desk;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.max(0, Math.min(1, k));
/** He works in bursts and stops to look: 0 while he looks, 1 while his paws go. */
const burst = (t: number, on: number, all: number) => {
  const k = t % all;
  return clamp(k / 0.16) * clamp((on - k) / 0.16);
};
const tap = (t: number, rate: number, shift: number) => Math.max(0, Math.sin((t * rate + shift) * Math.PI * 2));

/** His body at second `t` of the work. */
export function workPose(tool: Tool, t: number): Pose {
  const p = { ...SEAT };
  if (tool === "type") {
    const b = burst(t, 2.3, 3.2);
    // the paws wander over the keys and strike in turn
    p.nfx = 32 + Math.sin(t * 5.1) * 2.6 * b;
    p.ffx = 39 + Math.sin(t * 4.3 + 2) * 2.4 * b;
    p.nfy = TOP - 2 - tap(t, 4.6, 0) * 5 * b;
    p.ffy = TOP - 2.6 - tap(t, 4.6, 0.5) * 5 * b;
    p.nod += Math.sin(t * 9) * 0.02 * b + 0.05 * b;
    p.gx = 0.5 + Math.sin(t * 1.9) * 0.3;
    p.cy += Math.sin(t * 9.2) * 0.35 * b;
    p.gy = b > 0.5 ? 0.55 : 0.1;
  } else if (tool === "leaf") {
    // a paw holds the book; the other takes the corner and carries it over
    const k = (t % 1.9) / 1.9;
    const go = ease(clamp((k - 0.12) / 0.4));
    const back = ease(clamp((k - 0.6) / 0.3));
    const at = go * (1 - back);
    p.ffx = 30;
    p.ffy = TOP - 1;
    p.nfx = 54 - 19 * at;
    p.nfy = TOP - 6 - Math.sin(Math.PI * go) * 15 * (1 - back) - Math.sin(Math.PI * back) * 5;
    p.gx = 0.9 - 1.1 * at;
    p.gy = 0.8;
    p.nod += 0.1 - 0.06 * Math.sin(Math.PI * go);
    p.tilt = -0.05 + at * 0.08;
  } else if (tool === "write") {
    const { x, y } = penAt(t);
    p.nfx = x - 3;
    p.nfy = y - 1.5;
    p.ffx = 31;
    p.ffy = TOP - 1;
    p.gx = 0.6;
    p.gy = 0.8;
    p.nod += 0.13;
    p.tilt = -0.09 + Math.sin(t * 1.4) * 0.03;
  } else {
    const b = burst(t, 1.9, 2.8);
    p.nfx = 43 + Math.round(Math.sin(t * 3.7) * 2) * 2.4 * b;
    p.nfy = TOP - 4.5 - tap(t, 3.4, 0) * 5.5 * b;
    p.ffx = 31;
    p.ffy = TOP - 1;
    p.gx = 0.6;
    p.gy = b > 0.4 ? 0.8 : -0.1;
    p.tilt = b > 0.4 ? 0 : 0.09;
    p.nod += 0.08 * b;
  }
  return p;
}

const LINE = 1.25;
const ROWS = 4;
/** Lines run from the top of the sheet, its far edge, down towards him. */
const ROW_X = (i: number) => 40.6 - i * 1.1;
const ROW_Y = (i: number) => TOP - 10.6 + i * 2.6;
/** The pen on the sheet: along a line, up, and back to the start of the next. */
function penAt(t: number) {
  const row = Math.floor(t / LINE) % ROWS;
  const k = (t % LINE) / LINE;
  const down = k < 0.76;
  const along = down ? k / 0.76 : 1 - (k - 0.76) / 0.24;
  return { x: ROW_X(row) + along * 15, y: ROW_Y(row) - (down ? Math.abs(Math.sin(t * 21)) * 1.1 : 4 * Math.sin((Math.PI * (k - 0.76)) / 0.24)), row, along: down ? along : 1 };
}

const round = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) => {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const quad = (g: G, pts: [number, number][], fill: string | CanvasGradient) => {
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineJoin = "round";
  g.lineWidth = 1.6;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  g.stroke();
};

/** The desk, and what stands behind his paws. `done`: sheets on the pile, one for each finished step. */
export function drawDesk(g: G, tool: Tool, t: number, coat: Coat, wood: string, done: number, up = 1) {
  // legs and top
  round(g, 28, TOP + 2, 3.4, -TOP - 2, 1.4, coat.far);
  round(g, 80, TOP + 2, 3.4, -TOP - 2, 1.4, coat.far);
  round(g, 23, TOP, 65, 4.6, 2.3, wood);
  round(g, 23, TOP + 3, 65, 1.6, 0.8, `${coat.shade}33`);
  // the pile of what is done
  for (let i = 0; i < Math.min(5, done); i++) round(g, 69 + (i % 2) * 1.2, TOP - 2.6 - i * 2.5, 14, 2.1, 0.7, i % 2 ? coat.ear : coat.earDeep);
  g.save();
  rise(g, up);
  if (tool === "type") {
    round(g, 28, TOP - 2, 24, 2.2, 1, coat.shade);
    // the lit screen on his chest, felt more than seen
    const glow = g.createRadialGradient(47, TOP - 14, 2, 40, TOP - 18, 26);
    glow.addColorStop(0, `${coat.ear}66`);
    glow.addColorStop(1, `${coat.ear}00`);
    g.fillStyle = glow;
    g.beginPath();
    g.arc(40, TOP - 18, 26, 0, Math.PI * 2);
    g.fill();
  } else if (tool === "leaf") {
    // an open book leaning on its stand: two pages, their lines, the cover's edge
    quad(g, [[27, TOP - 0.6], [65, TOP - 0.6], [69, TOP - 13.6], [31, TOP - 13.6]], coat.earDeep);
    quad(g, [[28.4, TOP - 1.4], [45.4, TOP - 0.6], [49, TOP - 13.4], [32.2, TOP - 14.2]], "#ffffff");
    quad(g, [[46.6, TOP - 0.6], [63.6, TOP - 1.4], [67.4, TOP - 14.2], [50.2, TOP - 13.4]], "#ffffff");
    g.strokeStyle = `${coat.shade}66`;
    g.lineWidth = 0.9;
    g.lineCap = "round";
    g.beginPath();
    for (const [x, w] of [[31, 11], [50, 10]]) for (let i = 0; i < 4; i++) {
      g.moveTo(x + i * 0.8 + 0.6, TOP - 4 - i * 2.6);
      g.lineTo(x + i * 0.8 + w - (i === 1 ? 3 : 0), TOP - 4 - i * 2.6);
    }
    g.stroke();
  } else if (tool === "write") {
    quad(g, [[31.6, TOP - 0.6], [58, TOP - 0.6], [63.4, TOP - 13.6], [37.4, TOP - 13.6]], coat.earDeep);
    quad(g, [[33, TOP - 1.4], [57, TOP - 1.4], [61.6, TOP - 12.6], [38, TOP - 12.6]], "#ffffff");
    const { row, along } = penAt(t);
    g.strokeStyle = coat.shade;
    g.lineWidth = 1.1;
    g.lineCap = "round";
    for (let i = 0; i <= row; i++) {
      const [x, y] = [ROW_X(i), ROW_Y(i)];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 15 * (i === row ? along : 0.72 + 0.28 * ((i * 7) % 3) / 2), y);
      g.stroke();
    }
  } else {
    quad(g, [[32, TOP - 0.8], [55, TOP - 0.8], [60, TOP - 17], [37.4, TOP - 17]], coat.earDeep);
    quad(g, [[33.6, TOP - 1.6], [54, TOP - 1.6], [57, TOP - 10.4], [36.6, TOP - 10.4]], "#ffffff");
    quad(g, [[38.4, TOP - 12.4], [57, TOP - 12.4], [58, TOP - 15.6], [39.6, TOP - 15.6]], coat.dark);
    // figures on its screen, a new one at each press
    g.fillStyle = coat.tip;
    for (let i = 0; i < 1 + (Math.floor(t * 3.4) % 5); i++) g.fillRect(54.6 - i * 3, TOP - 15.2, 1.9, 2.5);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) round(g, 36 + i * 4.7 + r, TOP - 3.6 - r * 2.8, 3.2, 1.8, 0.6, (r + i) % 4 === 3 ? coat.ear : `${coat.shade}40`);
    // the strip of paper it lets out as he counts
    const out = (t % 11.2) / 11.2;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 9;
    g.lineCap = "butt";
    g.beginPath();
    g.moveTo(50, TOP - 17.4);
    g.quadraticCurveTo(52 + out * 6, TOP - 20 - out * 13, 58 + out * 11, TOP - 18 - out * 9);
    g.stroke();
  }
  g.restore();
}

/** A thing coming up onto the desk, or going from it. */
function rise(g: G, up: number) {
  g.translate(0, TOP);
  g.scale(1, Math.max(0.001, up));
  g.translate(0, -TOP);
}

/** What stands before his paws: over them. */
export function drawBefore(g: G, tool: Tool, t: number, coat: Coat, up = 1) {
  g.save();
  rise(g, up);
  if (tool === "type") {
    // the computer's lid, its back to us
    const l = g.createLinearGradient(48, TOP - 24, 66, TOP);
    l.addColorStop(0, "#ffffff");
    l.addColorStop(1, coat.muzzle);
    quad(g, [[48, TOP - 1.4], [63, TOP - 1.4], [70, TOP - 21], [55, TOP - 21]], coat.shade);
    quad(g, [[49.4, TOP - 1.8], [63.6, TOP - 1.8], [70.4, TOP - 20.4], [56.2, TOP - 20.4]], l);
    g.fillStyle = coat.earDeep;
    g.beginPath();
    g.arc(60, TOP - 11, 2.4, 0, Math.PI * 2);
    g.fill();
  } else if (tool === "leaf") {
    const k = (t % 1.9) / 1.9;
    const go = ease(clamp((k - 0.12) / 0.42));
    if (go > 0 && go < 1) {
      // the page on its way over, standing up in the middle
      const a = Math.PI * go;
      const [c, u] = [Math.cos(a), Math.sin(a)];
      const page = (bx: number, by: number): [number, number] => [bx + c * 17, by - u * 17];
      g.fillStyle = "#ffffff";
      g.strokeStyle = `${coat.shade}66`;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(46, TOP - 1);
      g.quadraticCurveTo(46 + c * 6, TOP - 5 - u * 14, ...page(46, TOP - 1));
      g.lineTo(...page(49.6, TOP - 13.6));
      g.quadraticCurveTo(49.6 + c * 6, TOP - 17 - u * 14, 49.6, TOP - 13.6);
      g.closePath();
      g.fill();
      g.stroke();
    }
  } else if (tool === "write") {
    const { x, y } = penAt(t);
    g.lineCap = "round";
    g.strokeStyle = coat.tip;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x + 0.8, y - 1.6);
    g.lineTo(x - 4.6, y - 14);
    g.stroke();
    g.strokeStyle = coat.dark;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 0.8, y - 1.8);
    g.stroke();
  }
  g.restore();
}
