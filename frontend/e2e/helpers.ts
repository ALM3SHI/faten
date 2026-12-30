import type { Page } from "@playwright/test";

export const STUDENT = { uid: "e2e-omar", email: "omar@test.local", displayName: "عمر", emailVerified: true };

/**
 * Start the page already signed in (fake Firebase reads this key). Seeds only
 * on the tab's first page: the flag lives in window.name because logout
 * wipes local- and sessionStorage, and re-seeding would sign the user back in.
 * The welcome tour is marked as seen unless `tour: true` (it would cover the page).
 */
export async function signIn(page: Page, user = STUDENT, { tour = false, fennec = false }: { tour?: boolean; fennec?: boolean } = {}): Promise<void> {
  await page.addInitScript(
    ({ u, tour, fennec }) => {
      if (window.name.includes("e2e-auth")) return;
      localStorage.setItem("firebase:authUser:e2e:[DEFAULT]", JSON.stringify(u));
      if (!tour) localStorage.setItem("uqu_tour_done_v1", `${u.uid}:1`);
      if (!fennec) localStorage.setItem("faten-companion", JSON.stringify({ state: { mode: "off", awayDay: null, said: {} }, version: 0 }));
      window.name += " e2e-auth";
    },
    { u: user, tour, fennec },
  );
}

/** Put documents into the fake Firestore before the app loads. */
export async function seedFirestore(page: Page, docs: Record<string, unknown>): Promise<void> {
  await page.addInitScript((d) => {
    if (window.name.includes("e2e-fs")) return;
    const all = JSON.parse(localStorage.getItem("__e2e_firestore__") || "{}");
    localStorage.setItem("__e2e_firestore__", JSON.stringify({ ...all, ...d }));
    window.name += " e2e-fs";
  }, docs);
}

/** Read the fake Firestore as the app left it. */
export async function readFirestore(page: Page): Promise<Record<string, Record<string, unknown>>> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("__e2e_firestore__") || "{}"));
}

/** Minimal valid PDF bytes — the mock API never parses it. */
export const TINY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8",
);
