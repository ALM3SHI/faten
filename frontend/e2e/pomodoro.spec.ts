import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("the focus timer starts, pauses and resets, and shows today's sessions", async ({ page }) => {
  await page.goto("/pomodoro/");
  await expect(page.getByRole("heading", { name: "جلسة تركيز", level: 1 })).toBeVisible();
  await expect(page.getByText("أكملت جلستي تركيز اليوم")).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "المدة بالدقائق" })).toHaveValue("25");

  await page.getByRole("button", { name: "ابدأ", exact: true }).click();
  const pause = page.getByRole("button", { name: "وقّف" });
  await expect(pause).toBeVisible();
  await pause.click();
  await expect(page.getByRole("button", { name: "ابدأ", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "إعادة الضبط" }).click();
  await expect(page.getByRole("button", { name: "ابدأ", exact: true })).toBeVisible();
});

test("the timer counts the time that passed: asleep, on another page, after a reload", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-13T12:10:00+03:00") });
  await page.goto("/pomodoro/");
  const clock = page.locator("[data-stage]").getByText(/^\d\d:\d\d$/);
  await page.getByRole("button", { name: "ابدأ", exact: true }).click();
  await expect(page.getByText("12:35 م")).toBeVisible();
  await page.clock.fastForward("10:00"); // the screen was off: no tick ran
  await expect(clock).toHaveText(/^1[45]:/);
  await page.reload();
  await expect(clock).toHaveText(/^1[45]:/);
  // it ends while the student is on another page, and is written down there
  const logged = page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/api/pomodoro/log"));
  await page.goto("/dashboard/");
  await page.clock.fastForward("16:00");
  expect((await logged).postDataJSON()).toMatchObject({ duration: 25, type: "focus", date: "2026-10-13" });
  await page.goto("/pomodoro/");
  await expect(page.getByRole("button", { name: "ابدأ", exact: true })).toBeVisible();
});

test("break modes are one tap away, and the page links back to «وقتي»", async ({ page }) => {
  await page.goto("/pomodoro/");
  await page.getByRole("button", { name: "استراحة", exact: true }).click();
  await page.getByRole("button", { name: "استراحة طويلة" }).click();
  await page.getByRole("button", { name: "تركيز", exact: true }).click();
  await page.getByRole("navigation", { name: "مسار الصفحة" }).getByRole("link", { name: "وقتي" }).click();
  await expect(page).toHaveURL(/\/time\/?$/);
});
