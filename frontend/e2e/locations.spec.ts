import { expect, test } from "@playwright/test";

// The map is public: no sign-in, so a visitor can find a room from a shared link.
test("search finds a room, and picking it draws a route from the main entrance", async ({ page }) => {
  await page.goto("/locations/");
  await expect(page.getByRole("heading", { name: "الخريطة والقاعات", level: 1 })).toBeVisible();

  await page.getByRole("textbox", { name: "بحث", exact: true }).fill("المكتبة");
  const library = page.getByRole("button", { name: /^المكتبة/ });
  await expect(library).toBeVisible();
  // the search narrows the list
  await expect(page.getByRole("button", { name: /^قاعة 1 / })).toHaveCount(0);

  await library.click();
  await expect(page.getByRole("heading", { name: "المكتبة", level: 3 })).toBeVisible();
  await expect(page.getByRole("complementary").getByText("المدخل الرئيسي")).toBeVisible();
  await page.getByRole("button", { name: "ابدأ", exact: true }).click();
  await expect(page.getByRole("heading", { name: "المسار" })).toBeVisible();
  await expect(page.getByText("المسافة")).toBeVisible();
  await expect(page.getByText(/^\d+ م$/)).toBeVisible();
  await expect(page.getByRole("button", { name: /تغيير نقطة البداية/ })).toBeVisible();

  // the drawn route, not its summary, is what fills a phone while walking
  const map = page.locator("svg[viewBox='0 0 100 100']").filter({ has: page.locator("polygon") });
  await expect.poll(async () => (await map.boundingBox())?.height ?? 0).toBeGreaterThan(280);
});

test("the map can be zoomed and reset", async ({ page }) => {
  await page.goto("/locations/");
  await page.getByRole("button", { name: "تكبير" }).click();
  await page.getByRole("button", { name: "تصغير" }).click();
  await page.getByRole("button", { name: "إعادة الضبط" }).click();
  await expect(page.getByRole("heading", { name: "الخريطة والقاعات", level: 1 })).toBeVisible();
});

test("the plan says what it covers, and is read by the names the list uses", async ({ page }) => {
  await page.goto("/locations/?target=Room_75");
  await expect(page.getByText("الدور الأرضي لمبنى واحد.")).toBeVisible();
  await expect(page.locator("img.floor-plan")).toHaveAttribute("src", "/floor-plan.webp");
  await expect(page.locator("svg text", { hasText: /^76$/ })).toHaveCount(1);
  await expect(page.locator("svg text", { hasText: /^G\d/ })).toHaveCount(0);
});

test("a place whose door is not drawn is shown, and no way to it is offered", async ({ page }) => {
  await page.goto("/locations/?target=Room_12");
  await expect(page.getByText(/ما عندنا بابها/)).toBeVisible();
  await expect(page.getByRole("button", { name: "ابدأ", exact: true })).toHaveCount(0);
});

test("a room of another building: the student writes the way once", async ({ page }) => {
  await page.goto("/locations/?room=B-112");
  await expect(page.getByRole("status").filter({ hasText: "مو على خريطتنا" })).toBeVisible();
  await page.getByRole("button", { name: "اكتب طريقها" }).click();
  await page.getByLabel("كيف توصل لها؟").fill("من المدخل الجانبي");
  await page.getByRole("button", { name: "احفظ" }).click();
  await page.reload();
  await expect(page.getByText("من المدخل الجانبي", { exact: true })).toBeVisible();
});
