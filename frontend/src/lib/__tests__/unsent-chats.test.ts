import { beforeEach, expect, it, vi } from "vitest";
import { isMissingPart } from "@/lib/missing-part";
import { markSent, markUnsent, withUnsent } from "@/lib/unsent-chats";

const t = (id: string, updatedAt: string) => ({ id, updatedAt });

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});

it("a conversation the account never got stays; one deleted elsewhere does not come back", () => {
  markUnsent("new");
  const all = withUnsent([t("old", "2026-10-01")], [t("new", "2026-10-02"), t("old", "2026-10-01"), t("deleted", "2026-09-01")]);
  expect(all.map((x) => x.id)).toEqual(["new", "old"]);
  markSent("new");
  expect(withUnsent([t("old", "2026-10-01")], [t("new", "2026-10-02")]).map((x) => x.id)).toEqual(["old"]);
});

it("the newer copy of an unsent one is kept", () => {
  markUnsent("a");
  expect(withUnsent([t("a", "2026-10-05")], [t("a", "2026-10-02")])[0].updatedAt).toBe("2026-10-05");
});

it("a missing part of the site is told from other errors", () => {
  expect(isMissingPart(Object.assign(new Error("Failed to load chunk /_next/static/chunks/a.js"), { name: "ChunkLoadError" }))).toBe(true);
  expect(isMissingPart(new TypeError("x is undefined"))).toBe(false);
});
