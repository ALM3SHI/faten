import { beforeEach, expect, it, vi } from "vitest";
import { readOwn, writeOwn } from "@/lib/own-words";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.stubGlobal("window", { dispatchEvent: () => true });
});

it("keeps one line under a name, however it is spelled, and forgets an empty one", () => {
  writeOwn("uqu_room_notes", "25 b-112", "  من المدخل \n الجانبي ");
  expect(readOwn("uqu_room_notes", "25  B-112 ")).toBe("من المدخل الجانبي");
  expect(readOwn("uqu_course_teachers", "25 B-112")).toBe("");
  expect(readOwn("uqu_room_notes", "constructor")).toBe("");
  writeOwn("uqu_room_notes", "25 B-112", " ");
  expect(readOwn("uqu_room_notes", "25 B-112")).toBe("");
});
