/**
 * Rooms the building plan (src/data/map-data.json) certainly has, by the exact
 * name it gives them. Written out here because the plan itself is 80 kB and
 * «اليوم» only needs to know whether there is a way to show; rooms.test.ts
 * keeps the two the same.
 */

/** «قاعة N» on the plan, each once and with a door (there are two «قاعة 30»; 12, 46 and 47 have no way in drawn). */
const NUMBERED = "1 2 3 4 5 6 8 9 10 11 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 31 33 34 35 36 37 38 39 40 42 43 44 48 49 52 53 55 58 60 64 65 66 67 69 71 73 76 83 84 85 86 87 88";
const PLACES: Record<string, string> = {
  ...Object.fromEntries(NUMBERED.split(" ").map((n) => [n, `Room_${n}`])),
  "12-0.015": "Room_72",
  "12-1.016": "Room_74",
  "12-0.017": "Room_75",
  المكتبة: "Room_32",
  المصلى: "Room_56",
  "مدرج كبير": "Room_62",
};

/** The plan's full room names begin with it («12-0.015»): the one building it is of. */
const BUILDING = "12";

/** «قاعة 13», but «معمل 1» and «المكتبة» as they are. */
export const roomName = (room: string, isolate = false): string => {
  const name = room.trim();
  // letters and digits keep their order inside an Arabic line
  const code = isolate ? `\u2066${name.replace(/-/g, "\u2011")}\u2069` : name;
  return /^[\dA-Za-z]/.test(name) ? `قاعة ${code}` : name;
};

/**
 * The address that shows a room on the map; null when the plan has no room of
 * exactly this name. A timetable that names another building has another
 * building's «قاعة 5»: that is never this one.
 */
export function roomOnMap(room: string | null | undefined, building?: string | null): string | null {
  const name = String(room ?? "").trim().replace(/^قاعة\s+/, "");
  const in_ = String(building ?? "").trim().replace(/^مبنى\s+/, "");
  if (in_ && in_ !== BUILDING) return null;
  const full = `${BUILDING}-${name}`;
  const id = Object.hasOwn(PLACES, name) ? PLACES[name] : in_ && Object.hasOwn(PLACES, full) ? PLACES[full] : null;
  return id ? `/locations?target=${id}` : null;
}
