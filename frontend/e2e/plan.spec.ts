import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("build the week, then tick a session done and see it on the strip", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-13T12:00:00+03:00")); // in term time: finals hold no lectures
  // the plan's old address opens «وقتي», which now holds it
  await page.goto("/plan/");
  await expect(page).toHaveURL(/\/time\/?$/);
  await expect(page.getByRole("heading", { name: "وقتي", exact: true })).toBeVisible();
  const build = page.getByRole("region", { name: "ابنِ أسبوعك" });
  await expect(build.getByText(/مواد? هذا الفصل/)).toBeVisible();
  await build.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();

  await expect(page.getByText(/أنجزت 0 من 4 جلسات هذا الأسبوع/)).toBeVisible();
  const strip = page.getByRole("tablist", { name: "أيام الأسبوع" });
  await strip.getByRole("tab", { name: /^الأحد/ }).click();
  const day = page.getByRole("region", { name: /الأحد/ });
  await expect(day.getByText("بداية الأسبوع: مراجعة خفيفة بعد المحاضرة.")).toBeVisible();
  // the lecture is context, the session is the card
  await expect(day.getByText(/^محاضرة، حتى/)).toBeVisible();
  await day.getByRole("button", { name: "ليش هذي الجلسة؟" }).click();
  await expect(day.getByText(/بعد محاضرة الذكاء الاصطناعي بيوم/)).toBeVisible();

  await day.getByRole("button", { name: /^تم: مراجعة الذكاء الاصطناعي/ }).click();
  await expect(page.getByText(/أنجزت 1 من 4 جلسات/)).toBeVisible();
  // the day's name (what a screen reader announces) carries the progress
  await expect(strip.getByRole("tab", { name: /^الأحد/ })).toHaveAccessibleName(/أنجزت 50 دقيقة/);

  // every current course appears in the balance
  const balance = page.getByRole("region", { name: "وقتك على المواد" });
  await expect(balance.getByText(/^50 دقيقة من ساعة و35 دقيقة$/).first()).toBeVisible();
});

test("a session starts a focus timer, and a dated appointment shows on its day", async ({ page }) => {
  await page.goto("/time/");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  await page.getByRole("tablist", { name: "أيام الأسبوع" }).getByRole("tab", { name: /^الأحد/ }).click();
  await page.getByRole("button", { name: "ابدأ" }).first().click();
  await expect(page).toHaveURL(/\/pomodoro\/?$/);
  await expect(page.getByText("مراجعة الذكاء الاصطناعي")).toBeVisible();
});

test("rebuilding asks first, and keeps the week", async ({ page }) => {
  await page.goto("/time/");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  await expect(page.getByText(/من 4 جلسات/)).toBeVisible();
  await page.getByRole("button", { name: "أعد بناء الأسبوع" }).click();
  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(dialog.getByText(/مواعيدك المسجّلة تبقى كما هي/)).toBeVisible();
  await dialog.getByRole("button", { name: "أعد البناء" }).click();
  await expect(page.getByText(/أنجزت 0 من 4 جلسات/)).toBeVisible();
});

test("a new week starts clean, and what was done stays with its own week", async ({ page }) => {
  // a Tuesday, then the Tuesday after
  await page.clock.setFixedTime(new Date("2027-01-05T09:00:00+03:00"));
  await page.goto("/time/?day=0");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  await page.getByRole("button", { name: /^تم: مراجعة الذكاء الاصطناعي/ }).click();
  await expect(page.getByText(/أنجزت 1 من 4 جلسات/)).toBeVisible();

  await page.clock.setFixedTime(new Date("2027-01-12T09:00:00+03:00"));
  await page.goto("/time/?day=0");
  await expect(page.getByText(/أنجزت 0 من 4 جلسات/)).toBeVisible();
  await page.getByRole("button", { name: /^تم: مراجعة الذكاء الاصطناعي/ }).click();
  await expect(page.getByText(/أنجزت 1 من 4 جلسات/)).toBeVisible();

  // both weeks are remembered
  const marks = await page.evaluate(() => JSON.parse(localStorage.getItem("uqu_ai_plan_v1")!).state.completed);
  expect(marks).toEqual(["الأحد|16:00|CS3301|@2027-01-03", "الأحد|16:00|CS3301|@2027-01-10"]);
});
