import { describe, expect, it } from "vitest";
import { route, under, type Box, type Step } from "@/lib/terrain";

const reach = { size: 100, width: 1200 };
const box = (id: number, left: number, top: number, w: number, h: number, line = false): Box => ({ id, left, top, right: left + w, bottom: top + h, line });
const moves = (s: Step[] | null) => s?.map((x) => x.move).join(" ");

describe("terrain", () => {
  // two tall cards, one over the other, as on most pages
  const stack = [box(1, 100, 200, 800, 300), box(2, 100, 520, 800, 300), box(3, 100, 840, 800, 200)];

  it("goes down a tall card by its side, and up the same way", () => {
    expect(moves(route(stack, 1, 300, 2, 500, reach))).toBe("walk down hop walk");
    expect(moves(route(stack, 2, 300, 1, 500, reach))).toBe("walk up walk");
    expect(route(stack, 1, 300, 2, 500, reach)?.[1]).toEqual({ move: "down", on: 1, side: -1 });
  });

  it("passes every card on the way, never over one", () => {
    expect(moves(route(stack, 1, 300, 3, 500, reach))).toBe("walk down hop walk down hop walk");
  });

  it("steps off a low box, and hops between neighbours", () => {
    expect(moves(route([box(1, 100, 200, 400, 60), box(2, 100, 280, 400, 300)], 1, 200, 2, 300, reach))).toBe("walk hop walk");
    const bars = [box(1, 100, 300, 60, 200), box(2, 180, 260, 60, 240), box(3, 260, 340, 60, 160)];
    expect(moves(route(bars, 1, 130, 3, 290, reach))).toMatch(/^walk hop( walk hop)? walk$/);
  });

  it("does not leap across the page or up a wall", () => {
    expect(route([box(1, 0, 300, 200, 100), box(2, 700, 300, 200, 100)], 1, 100, 2, 800, reach)).toBeNull();
    // higher than a hop, and nothing to climb: only a line
    expect(route([box(1, 0, 600, 400, 100), box(2, 0, 300, 400, 0, true)], 1, 100, 2, 200, reach)).toBeNull();
  });

  it("steps from a painting's ground to the card under it and back", () => {
    const page = [box(1, 100, 100, 800, 320), box(2, 100, 418, 800, 0, true), box(3, 100, 440, 800, 300)];
    expect(moves(route(page, 2, 500, 3, 300, reach))).toBe("walk hop walk");
    expect(moves(route(page, 3, 500, 2, 300, reach))).toBe("walk hop walk");
  });

  it("finds what he would land on", () => {
    expect(under(stack, 300, 510)?.id).toBe(2);
    expect(under(stack, 50, 100)).toBeNull();
  });
});
