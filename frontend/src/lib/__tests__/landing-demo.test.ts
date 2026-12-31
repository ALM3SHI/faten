import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ARTICLE, WAYS } from "@/lib/landing-demo";
import { MAP_DATA, NAV_GRAPH, NavEngine } from "@/lib/navEngine";

describe("the landing page's small screens say what the app says", () => {
  it("draws the ways the map finds", () => {
    const engine = new NavEngine(MAP_DATA, NAV_GRAPH);
    engine.build();
    for (const way of WAYS) {
      const found = engine.findPath("Room_MainEntrance", way.room)!;
      expect(found.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")).toBe(way.d);
      expect(found.distanceMeters).toBe(way.metres);
      expect(found.estimatedTime).toBe("أقل من دقيقة");
    }
  });

  it("quotes article 14 word for word", () => {
    const file = path.resolve(__dirname, "../../../../backend/knowledge/regulations_index.json");
    const text = JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8")));
    expect(text).toContain(ARTICLE);
  });
});
