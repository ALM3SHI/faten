import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The day's sky, فطن in it, and the site's two looks.

test("the sky says what this moment is, and the page keeps the time by itself", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-15T07:30:00+03:00") }); // half past seven in Riyadh, wherever the tests run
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
  const sky = page.locator("section[data-stage]");
  await expect(sky.getByRole("heading", { name: "التالي: محاضرة" })).toBeVisible();
  await expect(sky.getByText("بعد 30 دقيقة")).toBeVisible();
  // the sky is a picture of the hour: nothing in it moves the time, and scrolling over it only scrolls
  await expect(page.getByRole("slider")).toHaveCount(0);

  // the page was left open and slept through the first lecture
  await page.clock.fastForward("02:45:00");
  await expect(sky.getByRole("heading", { name: "الحين: محاضرة" })).toBeVisible();
  await expect(sky.getByText("شبكات الحاسب")).toBeVisible();
  await page.clock.fastForward("02:00:00"); // 12:15, nothing after it
  await expect(sky.getByText("خلص يومك")).toBeVisible();
  await expect(sky.getByRole("button", { name: /ابدأ/ })).toHaveCount(0);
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

test("with reduced motion nothing on the page keeps moving", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, undefined, { fennec: true });
  await page.goto("/dashboard/");
  await expect(page.getByRole("heading", { name: "أهلاً عمر" })).toBeVisible();
  const moving = await page.evaluate(() => document.querySelector("main")!.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === "running").length);
  expect(moving).toBe(0);
});
