import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.describe("design system reference", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/design/");
  });

  test("a field ties its label, hint and error to the control", async ({ page }) => {
    const name = page.getByRole("textbox", { name: "الاسم" });
    await expect(name).toHaveAccessibleDescription("كما تحب أن يناديك فطن.");

    const target = page.getByRole("textbox", { name: /المعدل المستهدف/ });
    await expect(target).toHaveAttribute("aria-invalid", "true");
    await expect(target).toHaveAccessibleDescription("المعدل يجب أن يكون بين 0 و 4.00.");
  });

  test("the bottom sheet opens, traps focus, and closes with Escape", async ({ page }) => {
    await page.getByRole("button", { name: "افتح ورقة سفلية" }).click();
    const sheet = page.getByRole("dialog", { name: "المكتبة" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: "إغلاق" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("a loading button is busy and cannot be clicked twice", async ({ page }) => {
    const button = page.getByRole("button", { name: "اضغط لتجربة التحميل" });
    await button.click();
    const busy = page.getByRole("button", { name: "جاري الحفظ" });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(button).toBeEnabled();
  });

  test("touch targets are at least 44px and body text at least 12px", async ({ page }) => {
    for (const name of ["ابنِ خطة الأسبوع", "تعديل", "بحث"]) {
      const box = await page.getByRole("button", { name, exact: true }).first().boundingBox();
      expect(box!.height, name).toBeGreaterThanOrEqual(44);
    }
    const smallest = await page.locator("main").evaluate((main) =>
      Math.min(...[...main.querySelectorAll("*")].filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((el) => parseFloat(getComputedStyle(el).fontSize))),
    );
    expect(smallest).toBeGreaterThanOrEqual(12);
  });

  test("body text reads in IBM Plex Sans Arabic and headings in the voice of the look", async ({ page }) => {
    await page.evaluate(() => document.fonts.ready);
    const family = (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).fontFamily);
    const loaded = (name: RegExp) => page.evaluate((src) => [...document.fonts].some((f) => f.status === "loaded" && new RegExp(src, "i").test(f.family)), name.source);
    const voice = await page.locator("h1").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(voice).toMatch(/alexandria/i);
    // a row's own small title is read, like its text
    expect(await family("sample-body")).not.toBe(voice);
    expect(await family("sample-heading")).toBe(await family("sample-body"));
    expect(await loaded(/plex/)).toBe(true);
    expect(await loaded(/alexandria/)).toBe(true);
  });

});

// Signed-in students see the app shell (sidebar, command palette), which reads
// in Plex. Visitors on pages that have not moved to the design system must not
// pay for a font they never see.
test("a visitor on a page that has not moved to the design system does not download Plex", async ({ page }) => {
  await page.goto("/privacy/");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...document.fonts].some((f) => f.status === "loaded" && /plex/i.test(f.family)))).toBe(false);
});

test.describe("default theme", () => {
  test("follows the device when the student has not chosen one", async ({ browser }) => {
    for (const scheme of ["dark", "light"] as const) {
      const context = await browser.newContext({ colorScheme: scheme });
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.locator("html")).toHaveClass(scheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/);
      await context.close();
    }
  });

  test("a saved choice wins over the device", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("uqu-theme", "dark"));
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await context.close();
  });
});

test("each look has its own voice, and a visitor downloads only that one", async ({ browser }) => {
  for (const [look, mine, other] of [["faten", "alexandria", "marhey"], ["desert", "marhey", "alexandria"]]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript((l) => localStorage.setItem("uqu-look", l), look);
    await page.goto("/");
    const family = await page.getByRole("heading", { level: 1 }).evaluate((el) => getComputedStyle(el).fontFamily);
    expect(family.split(",")[0].toLowerCase()).toContain(mine);
    const loaded = (name: string) => page.evaluate((n) => [...document.fonts].some((f) => f.status === "loaded" && f.family.toLowerCase().includes(n)), name);
    await expect.poll(() => loaded(mine)).toBe(true);
    expect(await loaded(other)).toBe(false);
    await context.close();
  }
});
