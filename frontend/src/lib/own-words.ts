/**
 * Small things only the student knows, in their own words: the way to a room
 * our plan does not have, a course's teacher and office. Kept on this device
 * and gone with the account's other data when they sign out.
 */
import { useSyncExternalStore } from "react";

export type OwnWords = "uqu_room_notes" | "uqu_course_teachers";
const CHANGED = "uqu-own-words";
export const LONGEST = 120;

const spell = (name: string) => name.replace(/\s+/g, " ").trim().toUpperCase();

function all(kind: OwnWords): Record<string, unknown> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(kind) ?? "{}");
    return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function readOwn(kind: OwnWords, name: string): string {
  const kept = all(kind);
  return Object.hasOwn(kept, spell(name)) ? String(kept[spell(name)]) : "";
}

/** An empty line forgets it. */
export function writeOwn(kind: OwnWords, name: string, text: string): void {
  const kept = all(kind);
  const line = text.replace(/\s+/g, " ").trim().slice(0, LONGEST);
  if (line) kept[spell(name)] = line;
  else delete kept[spell(name)];
  try {
    localStorage.setItem(kind, JSON.stringify(kept));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useOwn(kind: OwnWords, name: string): string {
  return useSyncExternalStore(subscribe, () => readOwn(kind, name), () => "");
}
