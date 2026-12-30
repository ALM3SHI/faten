import type { Look } from "@/lib/look";

/** The painted path up to the flag, as points of the land's picture in percent (public/look/land-*.webp). */
const PATHS: Record<Look, [number, number][]> = {
  faten: [[52, 96], [60, 87], [63.5, 80], [64.3, 75], [61, 69], [57.5, 62.5], [60, 58], [64, 52], [66, 46], [62, 39], [61.3, 37], [64, 31], [66.5, 25], [65.9, 20], [67.2, 12.5]],
  desert: [[52, 95], [59, 87.5], [63.5, 79], [63.3, 74], [60, 68.5], [57.2, 62], [59, 57.5], [63, 53.5], [65.3, 47.5], [62.5, 41.5], [61.6, 37], [64, 31], [66.4, 25], [65.2, 19], [67.2, 12.5]],
};
/** The picture is 2112 by 600: a percent across is this many times a percent down. */
const WIDE = 2112 / 600;

/**
 * How far up the path a GPA stands, 0 to 1: the flag is the target, the foot
 * of the mountain is a point and a quarter below it, so one good term is a
 * visible step.
 */
export function climbed(gpa: number, target: number): number {
  if (!(target > 0) || !(gpa > 0)) return 0;
  return Math.min(1, Math.max(0, (gpa - (target - 1.25)) / 1.25));
}

/** The point `k` of the way up, and the path walked so far. */
export function onPath(k: number, look: Look): { x: number; y: number; walked: string } {
  const points = PATHS[look];
  const steps = points.slice(1).map(([x, y], i) => Math.hypot((x - points[i][0]) * WIDE, y - points[i][1]));
  let left = Math.min(1, Math.max(0, k)) * steps.reduce((a, b) => a + b, 0);
  let walked = `M${points[0].join(" ")}`;
  for (const [i, step] of steps.entries()) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    if (left <= step) {
      const t = step ? left / step : 0;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      return { x, y, walked: `${walked}L${x.toFixed(2)} ${y.toFixed(2)}` };
    }
    left -= step;
    walked += `L${bx} ${by}`;
  }
  const [x, y] = points[points.length - 1];
  return { x, y, walked };
}
