import { describe, expect, it } from "vitest";
import { ACTS, GAITS, JOINTS, POSES, bend, paw, stride, withFace, type GaitName } from "@/lib/fennec-pose";
import { TOP, workPose, type Tool } from "@/components/fennec/desk";


describe("fennec pose", () => {
  it("keeps a planted paw where it is while he moves over it", () => {
    for (const name of Object.keys(GAITS) as GaitName[]) {
      const g = GAITS[name];
      const [a, b] = [paw(0.02, g), paw(0.02 + g.stance / 2, g)];
      expect(a[1]).toBe(0);
      // what the paw goes back is what he went forward
      expect(a[0] - b[0]).toBeCloseTo((g.length * g.stance) / 2, 5);
    }
  });
  it("always has a paw on the ground in a walk, and all in the air at some point of a run", () => {
    const down = (name: GaitName, k: number) => { const p = stride(k, name); return [p.nfy, p.ffy, p.nhy, p.fhy].filter((y) => y === 0).length; };
    const at = Array.from({ length: 40 }, (_, i) => i / 40);
    expect(Math.min(...at.map((k) => down("walk", k)))).toBeGreaterThanOrEqual(2);
    expect(Math.min(...at.map((k) => down("run", k)))).toBe(0);
  });
  it("bends a limb without stretching it", () => {
    const [x, y] = bend(0, 0, 10, 20, 13, 14, 1);
    expect(Math.hypot(x, y)).toBeCloseTo(13, 5);
    expect(Math.hypot(x - 10, y - 20)).toBeCloseTo(14, 5);
  });
  it("puts a feeling on a pose, and never opens a sleeping eye", () => {
    expect(withFace(POSES.sleep, "surprised").lid).toBe(0);
    expect(withFace(POSES.sit, "worried").earN).toBeGreaterThan(POSES.sit.earN);
    for (const p of Object.values(POSES)) for (const j of JOINTS) expect(Number.isFinite(p[j])).toBe(true);
  });
  it("does his small things in whole numbers of joints, and ends each one still", () => {
    for (const { last, at } of Object.values(ACTS)) {
      for (let t = 0; t <= last; t += 0.1) for (const j of JOINTS) expect(Number.isFinite(at(t)[j])).toBe(true);
      const [a, b] = [at(last - 0.01), at(last)];
      for (const j of JOINTS) expect(Math.abs(a[j] - b[j])).toBeLessThan(3);
    }
  });
  it("keeps his paws on the desk and over it, whatever he works with", () => {
    for (const tool of ["type", "leaf", "write", "count"] as Tool[])
      for (let t = 0; t < 12; t += 0.07) {
        const p = workPose(tool, t);
        for (const y of [p.nfy, p.ffy]) expect(y).toBeLessThanOrEqual(TOP);
        for (const x of [p.nfx, p.ffx]) expect(x > 24 && x < 72).toBe(true);
      }
  });
});
