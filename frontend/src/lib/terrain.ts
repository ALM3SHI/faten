/**
 * The page as ground. Every box on it (a card, a picture, a bar of the week) is
 * solid: فطن walks along its top, climbs its sides, and hops to a neighbour
 * that is near enough. There is no other way about, so he is never in the air
 * but for a hop. Pure geometry in window pixels: components/companion/walker.ts
 * reads the boxes off the page and does the moving.
 */

export interface Box {
  id: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Only a line to stand on (the ground of a painting, the phone's bar): no sides to climb. */
  line?: boolean;
}

export type Side = -1 | 1;
export type Step =
  /** Along the top of the box he is on. */
  | { move: "walk"; on: number; to: number }
  /** Round the corner and down its side, or from its foot up to its top. */
  | { move: "down"; on: number; side: Side }
  | { move: "up"; on: number; side: Side }
  /** To the top of another box. */
  | { move: "hop"; on: number; to: number };

export interface Reach {
  /** His height. */
  size: number;
  /** How wide the window is. */
  width: number;
}

/** Feet stay off the rounded corners. */
export const INSET = 14;
const clamp = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
const onTop = (b: Box, x: number) => clamp(x, b.left + INSET, b.right - INSET);

/** The most he hops: up, down, and across. */
export const hops = (size: number) => ({ up: size * 0.95, down: size * 2.1, across: size * 1.5 });

/** Straight from the top of one box to the top of another, if a fox could. */
function hop(a: Box, b: Box, x: number, { size }: Reach): { from: number; to: number; cost: number } | null {
  const far = hops(size);
  const dy = b.top - a.top;
  if (dy < -far.up || dy > far.down) return null;
  const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  let from: number;
  let to: number;
  if (overlap <= 2 * INSET) {
    // side by side: from the end of one to the start of the other
    const right = b.left + b.right > a.left + a.right;
    from = right ? a.right - INSET : a.left + INSET;
    to = right ? b.left + INSET + 6 : b.right - INSET - 6;
  } else if (dy > 0 && b.top >= a.bottom - 6) {
    // under it: off the nearer end, never through it
    const side: Side = Math.abs(x - a.left) < Math.abs(a.right - x) ? -1 : 1;
    from = side < 0 ? a.left + INSET : a.right - INSET;
    to = onTop(b, from);
    if (a.bottom - a.top > size * 1.15) return null; // too tall to step off: he climbs down
  } else if (dy < 0 && a.top >= b.bottom - 6) {
    const side: Side = Math.abs(x - b.left) < Math.abs(b.right - x) ? -1 : 1;
    to = side < 0 ? b.left + INSET : b.right - INSET;
    from = onTop(a, to);
    if (b.bottom - b.top > size * 0.8) return null;
  } else {
    // one in front of the other
    from = onTop(a, clamp(x, b.left + INSET, b.right - INSET));
    to = onTop(b, from);
  }
  if (Math.abs(to - from) > far.across + (overlap > 0 ? Math.abs(dy) * 0.4 : 0)) return null;
  return { from, to, cost: Math.abs(x - from) + Math.hypot(to - from, dy) * 1.4 + 40 };
}

/** By way of the upper box's side: its foot must be near the lower one's top. */
function climb(upper: Box, lower: Box, x: number, down: boolean, { size, width }: Reach): { side: Side; corner: number; foot: number; cost: number } | null {
  if (upper.line || lower.top < upper.top + 4) return null;
  const gap = lower.top - upper.bottom;
  if (gap < -8 || gap > size * 1.1) return null;
  let best: { side: Side; corner: number; foot: number; cost: number } | null = null;
  for (const side of [-1, 1] as Side[]) {
    const edge = side < 0 ? upper.left : upper.right;
    const foot = onTop(lower, edge);
    if (Math.abs(foot - edge) > size * 1.1) continue;
    const corner = side < 0 ? upper.left + INSET : upper.right - INSET;
    // a side with room beside it, before one squeezed against the window
    const room = side < 0 ? edge : width - edge;
    const cost = Math.abs(x - (down ? corner : foot)) + (upper.bottom - upper.top) * 1.2 + Math.max(0, gap) + (room < size * 0.6 ? 90 : 0) + 60;
    if (!best || cost < best.cost) best = { side, corner, foot, cost };
  }
  return best;
}

/** The way from `x` on one box to `to` on another, or null when there is none. */
export function route(boxes: Box[], start: number, x: number, goal: number, to: number, reach: Reach): Step[] | null {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const target = byId.get(goal);
  if (!target || !byId.has(start)) return null;
  if (start === goal) return [{ move: "walk", on: goal, to: onTop(target, to) }];
  interface Node {
    cost: number;
    x: number;
    steps: Step[];
  }
  const seen = new Map<number, Node>([[start, { cost: 0, x, steps: [] }]]);
  const open = new Set([start]);
  while (open.size) {
    let id = -1;
    for (const n of open) if (id < 0 || seen.get(n)!.cost < seen.get(id)!.cost) id = n;
    if (id === goal) break;
    open.delete(id);
    const a = byId.get(id)!;
    const here = seen.get(id)!;
    for (const b of boxes) {
      if (b.id === id) continue;
      const options: Node[] = [];
      const h = hop(a, b, here.x, reach);
      if (h) options.push({ cost: here.cost + h.cost, x: h.to, steps: [{ move: "walk", on: id, to: h.from }, { move: "hop", on: b.id, to: h.to }] });
      const d = climb(a, b, here.x, true, reach);
      if (d) options.push({ cost: here.cost + d.cost, x: d.foot, steps: [{ move: "walk", on: id, to: d.corner }, { move: "down", on: id, side: d.side }, { move: "hop", on: b.id, to: d.foot }] });
      const u = climb(b, a, here.x, false, reach);
      if (u) options.push({ cost: here.cost + u.cost, x: u.corner, steps: [{ move: "walk", on: id, to: u.foot }, { move: "up", on: b.id, side: u.side }] });
      for (const o of options) {
        const old = seen.get(b.id);
        if (old && old.cost <= o.cost) continue;
        seen.set(b.id, { ...o, steps: [...here.steps, ...o.steps] });
        open.add(b.id);
      }
    }
  }
  const found = seen.get(goal);
  return found ? [...found.steps, { move: "walk", on: goal, to: onTop(target, to) }] : null;
}

/** The box whose top is first under a point: where he lands if he is let go there. */
export function under(boxes: Box[], x: number, y: number): Box | null {
  return boxes.filter((b) => x >= b.left && x <= b.right && b.top >= y - 2).sort((a, b) => a.top - b.top)[0] ?? null;
}
