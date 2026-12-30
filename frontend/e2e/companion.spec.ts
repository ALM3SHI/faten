import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** فطن on the page: he finds what matters, points at it, and leaves when he is told to. */

const fox = (page: Page) => page.getByRole("button", { name: "كلّم فطن" });
/** Tuesday 13 October, half an hour before «قواعد البيانات» at 10:00 in B-204. */
const BEFORE_LECTURE = new Date("2026-10-13T09:30:00+03:00");

async function pull(page: Page, dx: number, dy: number, steps: number, gap: number) {
  const box = (await fox(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps);
    if (gap) await page.waitForTimeout(gap);
  }
  await page.mouse.up();
}

test("he says the lecture is near, shows the button, and his button does what it says", async ({ page }) => {
  await page.clock.install({ time: BEFORE_LECTURE });
  await signIn(page, undefined, { fennec: true });
  await page.goto("/dashboard/");
  const words = page.locator("[data-companion]").getByRole("status");
  await expect(words).toContainText("محاضرة قواعد البيانات بعد", { timeout: 15_000 });
  await page.locator("[data-companion]").getByRole("button", { name: "ورّني القاعة" }).click();
  await expect(page).toHaveURL(/\/locations/, { timeout: 15_000 });
});

test("waved away, he does not say it again", async ({ page }) => {
  test.slow();
  await page.clock.install({ time: BEFORE_LECTURE });
  await signIn(page, undefined, { fennec: true });
  await page.goto("/dashboard/");
  const layer = page.locator("[data-companion]");
  await layer.getByRole("button", { name: "مو الحين" }).click({ timeout: 15_000 });
  await expect(layer.getByRole("button", { name: "مو الحين" })).toHaveCount(0);
  await page.reload();
  await expect(fox(page)).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(layer.getByText("محاضرة قواعد البيانات بعد")).toHaveCount(0);
});

test("pressed, he sums the day up, and can be sent to rest and called back", async ({ page }) => {
  await signIn(page, undefined, { fennec: true });
  await page.goto("/profile/");
  await expect(fox(page)).toBeVisible();
  await fox(page).press("Enter");
  const layer = page.locator("[data-companion]");
  await expect(layer.getByRole("button", { name: "وش أسوي الحين؟" })).toBeVisible();
  await layer.getByRole("button", { name: "روح ارتاح" }).click();
  await expect(fox(page)).toBeHidden({ timeout: 10_000 });
  await page.getByRole("button", { name: "ناد فطن" }).click();
  await expect(fox(page)).toBeVisible();
});

test("thrown off the page he is gone, on the next page too", async ({ page }) => {
  await signIn(page, undefined, { fennec: true });
  await page.goto("/profile/");
  await expect(fox(page)).toBeVisible();
  await page.waitForTimeout(1500);
  const at = (await fox(page).boundingBox())!;
  await pull(page, page.viewportSize()!.width - 12 - (at.x + at.width / 2), -160, 7, 9);
  await expect(page.getByRole("button", { name: "ناد فطن" })).toBeVisible({ timeout: 10_000 });
  await expect(fox(page)).toBeHidden();
  await page.goto("/transcript/");
  await expect(page.getByRole("button", { name: "ناد فطن" })).toBeVisible();
  await expect(fox(page)).toBeHidden();
});

test("the profile decides how much of him there is", async ({ page }) => {
  await signIn(page);
  await page.goto("/profile/#notifications");
  await expect(fox(page)).toHaveCount(0);
  const card = page.getByRole("region", { name: "فطن معك في الصفحات" });
  await card.getByRole("button", { name: /^معك دايم/ }).click();
  await expect(fox(page)).toBeVisible();
  await card.getByRole("button", { name: /^مرتاح/ }).click();
  await expect(fox(page)).toHaveCount(0);
});

test("with reduced motion he does not walk, and still speaks", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, undefined, { fennec: true });
  await page.goto("/profile/");
  await expect(fox(page)).toBeVisible();
  const first = await fox(page).boundingBox();
  await page.waitForTimeout(1200);
  expect((await fox(page).boundingBox())!.x).toBe(first!.x);
  await fox(page).click();
  await expect(page.locator("[data-companion]").getByRole("button", { name: "أبي أسألك" })).toBeVisible();
});
