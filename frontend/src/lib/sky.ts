import type { CSSProperties } from "react";
import type { Look } from "@/lib/look";

/** Minute, the sky's three colours from the top down, and how much of it is night. */
type Tone = [number, string, string, string, number];
const SKIES: Record<Look, Tone[]> = {
  faten: [
    [300, "#1B1464", "#4A3BD6", "#FF9E8A", 0.6],
    [400, "#3B3FD8", "#5C69F5", "#FFC9A8", 0],
    [720, "#2F55E8", "#3F7BF2", "#8FD3FF", 0],
    [960, "#3D4BE0", "#5A68F2", "#FFD9A0", 0],
    [1050, "#3A1E9E", "#8A3FC9", "#FF8C7A", 0],
    [1130, "#17104F", "#33239A", "#6A48C9", 0.85],
    [1410, "#0B0830", "#1C1463", "#352694", 1],
  ],
  desert: [
    [300, "#3A1D3D", "#8A4246", "#F6B26B", 0.5],
    [350, "#8A4238", "#C06A3C", "#FBDDA4", 0],
    [420, "#24707F", "#3F8C8C", "#FBDDA4", 0],
    [720, "#176F83", "#2C8D95", "#F3E0AE", 0],
    [960, "#23707D", "#B0713A", "#F7D493", 0],
    [1050, "#7A2435", "#B84A29", "#FBB04E", 0],
    [1130, "#24123A", "#5B2748", "#B4552F", 0.85],
    [1410, "#120A24", "#2B1638", "#5A2A3C", 1],
  ],
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => `rgb(${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k)).join(" ")})`;

/** The sky at a minute of the day, as custom properties. */
export function skyAt(minute: number, look: Look): CSSProperties {
  const tones = SKIES[look];
  const i = Math.max(0, tones.findLastIndex((t) => t[0] <= minute));
  const a = tones[i];
  const b = tones[Math.min(i + 1, tones.length - 1)];
  const k = a === b ? 0 : (minute - a[0]) / (b[0] - a[0]);
  const night = a[4] + (b[4] - a[4]) * k;
  return { "--sky-1": mix(a[1], b[1], k), "--sky-2": mix(a[2], b[2], k), "--sky-3": mix(a[3], b[3], k), "--night": night, "--light": 1 - night * 0.5 } as CSSProperties;
}

/** Always the same stars, so the server and the browser draw the same sky. */
export const STARS = (() => {
  let s = 7;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 80 }, () => ({ x: Math.round(next() * 1000), y: Math.round(next() ** 1.4 * 300), r: 0.6 + next() * 1.3, o: 0.35 + next() * 0.65 }));
})();
