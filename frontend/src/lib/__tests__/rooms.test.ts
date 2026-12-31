import { expect, it } from "vitest";
import { DEFAULT_START_ROOM_ID, MAP_DATA, NAV_GRAPH, hasWay, isSelectableRoom } from "@/data/mapData";
import { NavEngine } from "@/lib/navEngine";
import { roomOnMap } from "@/lib/rooms";

it("shows only a room the plan has by that very name, once, and with a door", () => {
  const labels = MAP_DATA.map((r) => r.label);
  for (const r of MAP_DATA) {
    const mine = roomOnMap(r.label);
    if (/^قاعة /.test(r.label) && hasWay(r) && labels.filter((l) => l === r.label).length === 1) expect(mine, r.label).toBe(`/locations?target=${r.id}`);
    else if (mine) expect(mine).toBe(`/locations?target=${r.id}`);
    if (mine) expect(hasWay(r), r.label).toBe(true);
  }
  expect(roomOnMap("13")).toBe("/locations?target=Room_13");
  expect(roomOnMap("12-0.017")).toBe("/locations?target=Room_75");
  for (const other of ["B-112", "1.042", "105", "30", "7", "12", "معمل 3", "", null, undefined, "constructor"]) expect(roomOnMap(other), String(other)).toBeNull();
});

it("does not mistake another building's room for this one's", () => {
  expect(roomOnMap("13", "25")).toBeNull();
  expect(roomOnMap("13", "12")).toBe("/locations?target=Room_13");
  expect(roomOnMap("0.017", "12")).toBe("/locations?target=Room_75");
  expect(roomOnMap("0.017", "25")).toBeNull();
  expect(roomOnMap("0.017")).toBeNull();
});

it("every place that is offered a way has one, from the main entrance", () => {
  const engine = new NavEngine(MAP_DATA, NAV_GRAPH);
  engine.build();
  for (const r of MAP_DATA.filter((x) => isSelectableRoom(x) && hasWay(x) && x.id !== DEFAULT_START_ROOM_ID)) {
    expect(engine.findPath(DEFAULT_START_ROOM_ID!, r.id)?.points.length ?? 0, r.label).toBeGreaterThan(1);
  }
});
