import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("five spaces; a detail page links back to its hub", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/exams/");
  const nav = page.getByRole("navigation", { name: info.project.name === "mobile" ? "التنقل الرئيسي" : "الأقسام" });
  await expect(nav.getByRole("link")).toHaveText(["اليوم", "وقتي", "موادي", "فطن", "معدّلي"]);
  await expect(nav.getByRole("link", { name: "وقتي" })).toHaveAttribute("aria-current", "page");

  // no sub-tabs: a back link to the space instead
  const crumb = page.getByRole("navigation", { name: "مسار الصفحة" });
  await expect(crumb.getByText("الاختبارات")).toBeVisible();
  await crumb.getByRole("link", { name: "وقتي" }).click();
  await expect(page).toHaveURL(/\/time\/?$/);

  await nav.getByRole("link", { name: "معدّلي" }).click();
  await expect(page).toHaveURL(/\/record\/?$/);
  await nav.getByRole("link", { name: "اليوم" }).click();
  await expect(page).toHaveURL(/\/dashboard\/?$/);
});

test("فطن asks and studies; the advisor is with the grades", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/study/");
  const modes = page.getByRole("navigation", { name: /^(وضع فطن|صفحات فطن)$/ });
  await expect(modes.getByRole("link")).toHaveText(["اسأل", "ذاكر محاضرة"]);
  await expect(modes.getByRole("link", { name: "ذاكر محاضرة" })).toHaveAttribute("aria-current", "page");
  await page.goto("/advisor/");
  const nav = page.getByRole("navigation", { name: info.project.name === "mobile" ? "التنقل الرئيسي" : "الأقسام" });
  await expect(nav.getByRole("link", { name: "معدّلي" })).toHaveAttribute("aria-current", "page");
});

test("the account menu holds the pages outside the spaces", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard/");
  await page.getByRole("button", { name: "حسابي والقائمة" }).click();
  await expect(page.getByRole("menuitem", { name: "الملف الشخصي والأهداف" })).toBeVisible();
  await page.getByRole("menuitem", { name: "الخريطة والقاعات" }).click();
  await expect(page).toHaveURL(/\/locations\/?$/);
});

test("the reviews are found from «موادي»", async ({ page }) => {
  await signIn(page);
  await page.goto("/course/");
  await page.getByRole("main").getByRole("link", { name: /تقييمات المواد/ }).click();
  await expect(page).toHaveURL(/\/community\/?$/);
  await expect(page.getByRole("navigation", { name: "مسار الصفحة" }).getByRole("link", { name: "موادي" })).toBeVisible();
});

test("a pressed link shows it at once, and coming back does not look like leaving", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.route(/\/record\/.*(txt|_rsc)/, async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  const link = page.getByRole("link", { name: "معدّلي", exact: true }).filter({ visible: true }).first();
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: "معدّلي" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "الصفحة تفتح" })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole("progressbar", { name: "الصفحة تفتح" })).toHaveCount(0);
});

test.describe("after a release", () => {
  // the worker answers from its own store, out of this test's reach
  test.use({ serviceWorkers: "block" });

  test("a tab from before a new version reads the page again by itself instead of showing an error", async ({ page }) => {
    await signIn(page);
    await page.goto("/dashboard/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(2500); // what is prepared ahead is here
    const had = new Set(await page.evaluate(() => performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname)));
    let gone = 0;
    // the release took the old version's parts away; reading the page again brings the new ones
    let reread = false;
    page.on("request", (r) => {
      if (r.isNavigationRequest()) reread = true;
    });
    await page.route(/\/_next\/static\/.*\.js/, (route) => {
      if (reread || had.has(new URL(route.request().url()).pathname)) return route.continue();
      gone++;
      return route.fulfill({ status: 404, body: "" });
    });
    await page.getByRole("link", { name: "معدّلي", exact: true }).filter({ visible: true }).first().click();
    await expect.poll(() => reread).toBe(true);
    expect(gone).toBeGreaterThan(0);
    await expect(page.getByRole("heading", { level: 1, name: "معدّلي" })).toBeVisible();
    await expect(page.getByText("صار خطأ غير متوقع")).toHaveCount(0);
  });
});
