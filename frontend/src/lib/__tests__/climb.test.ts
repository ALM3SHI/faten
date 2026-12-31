import { describe, expect, it } from "vitest";
import { climbed, onPath } from "@/lib/climb";

describe("climb", () => {
  it("puts the target at the top and a point and a quarter below it at the foot", () => {
    expect(climbed(3.75, 3.75)).toBe(1);
    expect(climbed(4, 3.75)).toBe(1);
    expect(climbed(2.5, 3.75)).toBe(0);
    expect(climbed(1, 3.75)).toBe(0);
    expect(climbed(3.62, 3.75)).toBeCloseTo(0.896, 3);
  });
  it("has nowhere to climb without a target or a GPA", () => {
    expect(climbed(3.5, 0)).toBe(0);
    expect(climbed(0, 3.5)).toBe(0);
  });
  it("walks from the foot to the flag, always upwards on the whole", () => {
    for (const look of ["faten", "desert"] as const) {
      expect(onPath(0, look)).toMatchObject({ x: 52 });
      expect(onPath(1, look)).toMatchObject({ x: 67.2, y: 12.5 });
      const heights = [0, 0.25, 0.5, 0.75, 1].map((k) => onPath(k, look).y);
      expect([...heights].sort((a, b) => b - a)).toEqual(heights);
    }
  });
});
