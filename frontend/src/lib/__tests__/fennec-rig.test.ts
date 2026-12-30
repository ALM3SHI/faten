import { describe, expect, it } from "vitest";
import { RUN, WALK, blend, leg, stand, stride, strideLength } from "@/lib/fennec-rig";

describe("فطن's walk", () => {
  it("keeps enough paws on the ground: at least two walking, and all four in the air never for long", () => {
    const down = (g: typeof WALK, p: number) => Object.values(g.offsets).filter((o) => (((p + o) % 1) + 1) % 1 < g.stance).length;
    for (let i = 0; i < 100; i++) expect(down(WALK, i / 100)).toBeGreaterThanOrEqual(2);
    const flying = Array.from({ length: 100 }, (_, i) => down(RUN, i / 100)).filter((n) => n === 0).length;
    expect(flying).toBeLessThan(25);
  });

  it("does not jump: every joint moves a little from one frame to the next, and a stride closes on itself", () => {
    for (const g of [WALK, RUN]) {
      const flat = (p: number) => Object.values(stride(p, g).legs).flat();
      for (let i = 0; i < 200; i++) flat(i / 200).forEach((v, k) => expect(Math.abs(v - flat((i + 1) / 200)[k])).toBeLessThan(0.09));
      flat(0).forEach((v, k) => expect(v).toBeCloseTo(flat(1)[k], 5));
    }
  });

  it("a paw on the ground goes straight back, and folds only in the air", () => {
    expect(leg(0, WALK)).toEqual([WALK.swing, 0]);
    expect(leg(0.3, WALK)[1]).toBe(0);
    expect(leg(0.8, WALK)[1]).toBeLessThan(-0.4);
  });

  it("covers more ground running, and stops without a snap", () => {
    expect(strideLength(RUN)).toBeGreaterThan(strideLength(WALK));
    const a = stride(0.4, WALK), b = stand(0);
    expect(blend(a, b, 0)).toEqual(a);
    expect(blend(a, b, 1).legs.nearFront[0]).toBeCloseTo(b.legs.nearFront[0]);
  });
});
