import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The day's sky, فطن in it, and the site's two looks.

test("the sun moves over the day and says what each hour holds", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-15T07:30:00") }); // local: the sky reads the device clock
  await page.route("**/api/workspace", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        success: true,
        profile: { basic: { name: "عمر" }, goals: {}, preferences: {} },
        transcript: { completedCourses: [], currentCourses: [], lastUpdated: null },
        schedule: {
          schedule: [
            { course_code: "CS3301", course_name: "الذكاء الاصطناعي", day: "الأحد", start_time: "08:00", end_time: "09:40", room: "A-101" },
            { course_code: "CS3303", course_name: "شبكات الحاسب", day: "الأحد", start_time: "10:00", end_time: "11:40", room: "B-112" },
          ],
          lastUpdated: "2026-10-01T08:00:00.000Z",
        },
        plan: { plan: null, model: null, generatedAt: null, completed: [] },
        chats: { threads: [] }, achievements: {}, notifications: [],
      },
    });
  });
  await signIn(page);
  await page.goto("/dashboard/");
  const sky = page.getByRole("region", { name: /^(التالي|الحين)/ });
  await expect(sky.getByText("الذكاء الاصطناعي")).toBeVisible();

  const sun = page.getByRole("slider", { name: "حرّك الشمس على يومك" });
  await sun.fill("630"); // 10:30
  await expect(sky.getByText("شبكات الحاسب")).toBeVisible();
  await expect(sun).toHaveAttribute("aria-valuetext", "10:30 ص، الحين شبكات الحاسب");
  await sun.fill("1200"); // 8 in the evening: nothing left
  await expect(sky.getByText("ما بقى شي بعد هالوقت")).toBeVisible();

  await sky.getByRole("button", { name: "ارجع للحين" }).click();
  await expect(sky.getByText("الذكاء الاصطناعي")).toBeVisible();

  // an hour in the list below moves the sun to it
  await page.getByRole("button", { name: /^10:00 ص، شوفها في سماء يومك/ }).click();
  await expect(sky.getByText("شبكات الحاسب")).toBeVisible();
});

test("the look is chosen in the profile, changes the whole site, and is remembered", async ({ page }) => {
  await signIn(page);
  await page.goto("/profile/");
  await page.getByRole("tab", { name: "الإعدادات" }).click();
  const looks = page.getByRole("group", { name: "شكل الموقع" });
  await expect(looks.getByRole("button", { name: /^فطن/ })).toHaveAttribute("aria-pressed", "true");
  await looks.getByRole("button", { name: /^الصحراء/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "desert");
  await expect(looks.getByRole("button", { name: /^الصحراء/ })).toHaveAttribute("aria-pressed", "true");

  // applied before the first paint on every other page, light or dark
  await page.goto("/time/");
  await expect(page.locator("html")).toHaveAttribute("data-look", "desert");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ds-brand").trim())).toBe("#a84a24");

  await page.goto("/profile/");
  await page.getByRole("tab", { name: "الإعدادات" }).click();
  await looks.getByRole("button", { name: /^فطن/ }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-look");
});

test("with reduced motion he stands still, and his words are still there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/dashboard/");
  await page.getByRole("button", { name: "سلّم على فطن" }).click();
  await expect(page.getByRole("status").filter({ hasText: "هلا!" })).toBeVisible();
  const moving = await page.evaluate(() => document.querySelector("main")!.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === "running").length);
  expect(moving).toBe(0);
});
