import { describe, expect, it } from "vitest";
import { daylightOf } from "@/lib/prayer-times";
import { lightAt, paintedMinute } from "@/lib/sky";

const NOV = daylightOf(new Date(2026, 10, 15));

describe("the day's light is the real one", () => {
  it("knows sunrise and maghrib in Makkah", () => {
    expect(NOV).toEqual({ fajr: 5 * 60 + 12, sunrise: 6 * 60 + 32, maghrib: 17 * 60 + 39 });
    expect(daylightOf(new Date(2026, 5, 20)).maghrib).toBeGreaterThan(19 * 60);
  });
  it("the sun rises at sunrise, is highest halfway and is down at maghrib", () => {
    expect(lightAt(NOV.sunrise, NOV)).toEqual({ moon: false, way: 0 });
    expect(lightAt(12 * 60 + 5, NOV).way).toBeCloseTo(0.5, 2);
    expect(lightAt(NOV.maghrib - 1, NOV)).toMatchObject({ moon: false });
    expect(lightAt(NOV.maghrib, NOV)).toEqual({ moon: true, way: 0 });
    expect(lightAt(NOV.sunrise - 1, NOV).way).toBeCloseTo(1, 2);
    expect(lightAt(0, NOV)).toMatchObject({ moon: true });
  });
  it("the colours follow it, and never jump backwards through the day", () => {
    expect(paintedMinute(NOV.maghrib - 15, NOV)).toBe(1050);
    expect(paintedMinute(2 * 60, NOV)).toBe(1410);
    let last = 0;
    for (let m = NOV.fajr; m < 1440; m += 10) {
      const p = paintedMinute(m, NOV);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });
});
