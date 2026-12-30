import { expect, test } from "@playwright/test";
import { seedFirestore, signIn } from "./helpers";

/** One name per page, one way back, and phone controls a finger can hit. */

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test("a page is called the same in its path and in its title, with one way back", async ({ page }) => {
  await signIn(page);
  for (const path of ["/schedule/", "/exams/", "/attendance/", "/pomodoro/", "/gpa/", "/transcript/"]) {
    await page.goto(path);
    const trail = page.getByRole("navigation", { name: "مسار الصفحة" });
    const name = await trail.locator("[aria-current=page]").innerText();
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(name);
    await expect(page.getByRole("button", { name: "رجوع", exact: true }), path).toHaveCount(0);
  }
});

test("the tools of «وقتي» are in view without scrolling", async ({ page }) => {
  await signIn(page);
  await page.goto("/time/");
  const link = page.getByRole("link", { name: "الغياب" }).first();
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/\/attendance\/?$/);
});

test("small session buttons answer to a 44px finger on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch screens only");
  await signIn(page);
  await page.goto("/time/");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  await page.getByRole("tablist", { name: "أيام الأسبوع" }).getByRole("tab", { name: /^الأحد/ }).click();
  const edit = page.getByRole("button", { name: /^تعديل مراجعة/ }).first();
  await edit.scrollIntoViewIfNeeded();
  // 21px from the centre on every side still lands on the same button
  const hits = await edit.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    return [[0, -21], [0, 21], [-21, 0], [21, 0]].map(([dx, dy]) => el.contains(document.elementFromPoint(x + dx, y + dy)));
  });
  expect(hits).toEqual([true, true, true, true]);
});

test("deleting the schedule asks first", async ({ page }) => {
  await signIn(page);
  await page.goto("/schedule/");
  await page.getByRole("button", { name: "حذف" }).click();
  const dialog = page.getByRole("dialog", { name: "حذف الجدول" });
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  // it fades out: until then its own «حذف» is on the page too
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/محاضرتان محفوظتان/)).toBeVisible();
  await page.getByRole("button", { name: "حذف" }).click();
  await dialog.getByRole("button", { name: "حذف" }).click();
  await expect(page.getByRole("heading", { name: "ارفع جدول المحاضرات (PDF)" })).toBeVisible();
});

test("«ذاكر محاضرة» names the next exam", async ({ page }) => {
  await seedFirestore(page, { "users/e2e-omar/exams/e1": { subject: "قواعد البيانات", date: inDays(4), time: "10:00", done: false } });
  await signIn(page);
  await page.goto("/study/");
  await expect(page.getByText(/أقرب اختبار عندك قواعد البيانات بعد 4 أيام/)).toBeVisible();
});
