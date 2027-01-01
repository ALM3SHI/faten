import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The service worker keeps the core screens once a student is signed in:
// with the network gone, «وقتي», the timetable and the map still open from
// what is saved on the device. Pages never opened get a clear offline page.

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("core screens open offline after a signed-in visit", async ({ page, context }) => {
  test.slow(); // the worker fetches and stores the core screens first
  await page.goto("/time/");
  await expect(page.getByRole("heading", { name: "وقتي", exact: true })).toBeVisible();

  // The worker is active and has stored the offline screens.
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15_000 });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const pages = await caches.open((await caches.keys()).find((k) => k.startsWith("faten-pages-")) ?? "none");
          return (await pages.keys()).map((r) => new URL(r.url).pathname);
        }),
      { timeout: 20_000 },
    )
    .toEqual(expect.arrayContaining(["/time/", "/schedule/", "/locations/"]));

  await context.setOffline(true);

  await page.goto("/schedule/");
  await expect(page.locator("main, #main").first()).toBeVisible();
  await expect(page).toHaveTitle(/فطن/);

  await page.goto("/time/");
  await expect(page.getByRole("heading", { name: "وقتي", exact: true })).toBeVisible();

  // A page never opened before: the offline page, in Arabic, with links that work offline.
  await page.goto("/pomodoro/");
  await expect(page.getByRole("heading", { name: "أنت غير متصل" })).toBeVisible();
  await expect(page.getByRole("link", { name: "الجدول" })).toBeVisible();

  await context.setOffline(false);
});

test("the promised screens open offline though only «اليوم» was ever opened", async ({ page, context }) => {
  test.slow();
  await page.goto("/dashboard/");
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15_000 });
  await expect
    .poll(() => page.evaluate(async () => (await (await caches.open("faten-static")).keys()).length), { timeout: 30_000 })
    .toBeGreaterThan(75); // every file the five screens load, also after they open
  await context.setOffline(true);
  for (const [path, name] of [["/time/", "وقتي"], ["/record/", "معدّلي"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name, exact: true, level: 1 })).toBeVisible();
    await expect(page.getByText("صار خطأ غير متوقع")).toHaveCount(0);
  }
  await context.setOffline(false);
});
