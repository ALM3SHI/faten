"use client";

/**
 * The names on the plan. The drawing prints its own room numbers, and prints
 * the same one on many rooms, so nobody can look a room up by them. The name
 * read here is the one the list and the search use: each place is covered with
 * its own colour and its name is written on it. The walls are the drawing's.
 */
import { MAP_DATA, isSelectableRoom, parsePoints, type Room } from "@/data/mapData";
import { cn } from "@/lib/utils";

const PLACES = MAP_DATA.filter(isSelectableRoom);
const HALLS = MAP_DATA.filter((r) => !isSelectableRoom(r));

/** What a student looks for by name, and finds from afar. */
const KNOWN = ["Room_MainEntrance", "Room_SideEntrance", "Room_32", "Room_56", "Room_62"];
/** Drawn as they are: their seats and rugs say what they are, and no number is printed on them. */
const DRAWN = new Set(["Room_MainEntrance", "Room_SideEntrance", "Room_62"]);
/** Four closets by the toilets, numbered on the drawing and not in our list. */
const CLOSETS = ["30.3,43.5 32.3,43.5 32.3,45.8 30.3,45.8", "30,52.2 32.2,52.2 32.2,54.2 30,54.2", "47.7,43.8 49.7,43.8 49.7,45.9 47.7,45.9", "47.5,52.3 49.6,52.3 49.6,54.3 47.5,54.3"];

type Point = { x: number; y: number };

/** The point of the room farthest from its walls: the middle of an L-shaped room is on its edge. */
function heartOf(points: string): Point & { room: number } {
  const at = parsePoints(points);
  const [x0, x1] = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x))];
  const [y0, y1] = [Math.min(...at.map((p) => p.y)), Math.max(...at.map((p) => p.y))];
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, room: 0 };
  // most rooms are plain boxes: their middle is it, and nothing need be searched
  const near = (a: number, b: number) => Math.abs(a - b) < 0.25;
  if (at.length === 4 && at.every((p) => (near(p.x, x0) || near(p.x, x1)) && (near(p.y, y0) || near(p.y, y1)))) return { ...best, room: Math.min(x1 - x0, y1 - y0) / 2 };
  const N = 16;
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const p = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N };
      let inside = false;
      let near = Infinity;
      at.forEach((a, k) => {
        const b = at[(k + 1) % at.length];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
        const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len));
        near = Math.min(near, Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)));
      });
      if (inside && near > best.room + 0.05) best = { ...p, room: near };
    }
  return best;
}

const HEART = new Map(PLACES.map((r) => [r.id, heartOf(r.points)]));
const WRITTEN = PLACES.filter((r) => !KNOWN.includes(r.id)).map((r) => {
  const { x, y, room } = HEART.get(r.id)!;
  const text = r.label.replace(/^قاعة /, "");
  return { id: r.id, text, x, y, size: Math.min(1.9, (room * 1.8) / (0.55 * text.length), room * 1.3) };
});

/** Under the rooms that are pressed: the paper their names are written on. */
export function RoomPatches() {
  return (
    <g aria-hidden className="pointer-events-none stroke-line-strong" strokeWidth={0.18}>
      {HALLS.map((r) => <polygon key={r.id} points={r.points} className="fill-info-soft stroke-none" />)}
      {PLACES.filter((r) => !DRAWN.has(r.id)).map((r) => <polygon key={r.id} points={r.points} className={r.label.startsWith("قاعة ") ? "fill-surface" : "fill-surface-sunken"} />)}
      {CLOSETS.map((c) => <polygon key={c} points={c} className="fill-surface-sunken" />)}
    </g>
  );
}

export function RoomNames() {
  return (
    <g aria-hidden className="nums pointer-events-none fill-ink opacity-0 transition-opacity in-data-[near=true]:opacity-100" textAnchor="middle" fontWeight={700}>
      {WRITTEN.map((r) => <text key={r.id} x={r.x} y={r.y} dy="0.35em" fontSize={r.size} direction={/^\d/.test(r.text) ? "ltr" : "rtl"}>{r.text}</text>)}
    </g>
  );
}

/** «قاعة 12-0.017»: the number is read left to right, or its two halves change places. */
export function PlaceLabel({ label }: { label: string }) {
  const number = label.match(/^قاعة (.+)$/)?.[1];
  return number ? <>قاعة <bdi dir="ltr">{number}</bdi></> : label;
}

/**
 * Written at one size whatever the zoom: the places known by name, and the one
 * chosen. By the plan's right wall a name grows inwards, or it would be cut.
 */
export function PlaceNames({ selectedId }: { selectedId: string | null }) {
  const chosen = PLACES.find((r) => r.id === selectedId);
  const shown = [...KNOWN.map((id) => PLACES.find((r) => r.id === id)).filter((r): r is Room => Boolean(r) && r !== chosen), ...(chosen ? [chosen] : [])];
  return shown.map((r) => {
    const { x, y } = HEART.get(r.id)!;
    return (
      <span
        key={r.id}
        aria-hidden
        className={cn("pointer-events-none absolute rounded-full border px-2 text-caption font-bold whitespace-nowrap", x > 90 ? "[--at:60%] md:[--at:88%]" : "[--at:50%]", r === chosen ? "border-transparent bg-brand text-on-brand" : "border-line-strong bg-surface text-ink")}
        style={{ left: `${x}%`, top: `${y}%`, transform: "translate(calc(-1 * var(--at)), -50%) scale(calc(1 / var(--zoom, 1)))", transformOrigin: "var(--at) 50%" }}
      >
        <PlaceLabel label={r.label} />
      </span>
    );
  });
}
