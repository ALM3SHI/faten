import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** فطن on the page: he finds what matters, points at it, and leaves when he is told to. */

/** A page with a place for him at every size. */
const HIS = "/dashboard/";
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

test("he brings up a near lecture where the page does not say it, at its foot, once in a visit", async ({ page }) => {
  test.slow();
  await page.clock.install({ time: BEFORE_LECTURE });
  await signIn(page, undefined, { fennec: true });
  const layer = page.locator("[data-companion]");
  // «اليوم» says it itself, in its card: there he keeps quiet
  await page.goto("/dashboard/");
  await expect(fox(page)).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(layer.getByText("محاضرة قواعد البيانات بعد")).toHaveCount(0);
  await page.goto("/community/");
  await expect(layer.getByRole("status")).toContainText("محاضرة قواعد البيانات بعد", { timeout: 15_000 });
  await expect(layer.locator("[data-docked]")).toBeVisible();
  // no way is offered to a room our plan does not have
  await expect(layer.getByRole("button", { name: "ورّني القاعة" })).toHaveCount(0);
  await layer.getByRole("button", { name: "فهمت" }).click();
  await expect(layer.getByRole("status")).toBeHidden();
  await page.waitForTimeout(6000);
  await expect(layer.getByRole("status")).toBeHidden();
  // nor after a reload: he was heard
  await page.reload();
  await expect(fox(page).or(page.getByRole("button", { name: "ناد فطن" }))).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(layer.getByText("محاضرة قواعد البيانات بعد")).toHaveCount(0);
});

test("pressed, he sums the day up, and can be sent to rest and called back", async ({ page }) => {
  await signIn(page, undefined, { fennec: true });
  await page.goto(HIS);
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
  await page.goto(HIS);
  await expect(fox(page)).toBeVisible();
  // he comes in on his feet: catch him once he stands still
  let before = "";
  await expect(async () => {
    const now = JSON.stringify(await fox(page).boundingBox());
    const same = now === before;
    before = now;
    expect(same).toBe(true);
  }).toPass({ intervals: [250], timeout: 12_000 });
  const at = (await fox(page).boundingBox())!;
  await pull(page, page.viewportSize()!.width - 12 - (at.x + at.width / 2), -160, 7, 9);
  await expect(page.getByRole("button", { name: "ناد فطن" })).toBeVisible({ timeout: 10_000 });
  await expect(fox(page)).toBeHidden();
  await page.goto("/transcript/");
  await expect(page.getByRole("button", { name: "ناد فطن" })).toBeVisible();
  await expect(fox(page)).toBeHidden();
});

test("asked where something is, he goes there and points at its button; a question goes to the chat", async ({ page }) => {
  test.slow();
  await signIn(page, undefined, { fennec: true });
  await page.goto(HIS);
  const layer = page.locator("[data-companion]");
  const box = layer.getByRole("textbox", { name: "اسأل فطن أو اطلب مكان شي" });
  await expect(fox(page)).toBeVisible();
  await fox(page).press("Enter");
  await box.fill("وين أضيف اختبار؟");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/exams/, { timeout: 15_000 });
  await expect(layer.getByRole("status")).toContainText("هنا تضيف اختبارك", { timeout: 20_000 });
  await layer.getByRole("button", { name: "فهمت" }).click();
  await fox(page).press("Enter");
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/chat/, { timeout: 15_000 });
  await expect(page.getByText(/27 ديسمبر 2026/).first()).toBeVisible({ timeout: 15_000 });
});

test("after a lecture he asks if they were there, and writes the absence down himself", async ({ page }) => {
  test.slow();
  await page.clock.install({ time: new Date("2026-10-13T12:20:00+03:00") });
  await signIn(page, undefined, { fennec: true });
  await page.goto("/dashboard/");
  const layer = page.locator("[data-companion]");
  await expect(layer.getByRole("status")).toContainText("خلصت محاضرة قواعد البيانات. حضرتها؟", { timeout: 20_000 });
  await layer.getByRole("button", { name: "لا، سجّل غيابي" }).click();
  await expect(layer.getByRole("status")).toContainText("سجّلتها");
  const day = page.getByRole("region", { name: "اليوم", exact: true });
  await expect(day.getByText("سجّلتها بدون عذر")).toBeVisible();
  // and it can be taken back where it shows
  await day.getByRole("button", { name: "تراجع" }).click();
  await expect(day.getByText("سجّلتها بدون عذر")).toHaveCount(0);
});

test("the profile decides how much of him there is", async ({ page }) => {
  await signIn(page);
  await page.goto("/profile/#notifications");
  await expect(fox(page)).toHaveCount(0);
  const card = page.getByRole("region", { name: "فطن معك في الصفحات" });
  await card.getByRole("button", { name: /^معك دايم/ }).click();
  // this far down the page he is under its top: his ears are at the edge, to call him
  await expect(fox(page).or(page.getByRole("button", { name: "ناد فطن" }))).toBeVisible();
  await card.getByRole("button", { name: /^مرتاح/ }).click();
  await expect(fox(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ناد فطن" })).toHaveCount(0);
});

test("with reduced motion he does not walk, and still speaks", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, undefined, { fennec: true });
  await page.goto(HIS);
  await expect(fox(page)).toBeVisible();
  const first = await fox(page).boundingBox();
  await page.waitForTimeout(1200);
  expect((await fox(page).boundingBox())!.x).toBe(first!.x);
  await fox(page).click();
  await expect(page.locator("[data-companion]").getByRole("textbox", { name: "اسأل فطن أو اطلب مكان شي" })).toBeVisible();
});

test("he is never on thin air: whenever he is not mid-hop, his feet are on a box of the page", async ({ page }) => {
  test.slow();
  await signIn(page, undefined, { fennec: true });
  /** How far his feet are from the nearest edge he could be on; null while he hops. */
  const gap = () =>
    page.evaluate(() => {
      const body = document.querySelector<HTMLCanvasElement>("[data-companion] canvas")!;
      if (body.hidden || body.dataset.on === "air") return null;
      const m = new DOMMatrix(getComputedStyle(body).transform);
      const unit = body.offsetWidth / 210;
      const [x, y] = [m.e + 105 * unit, m.f + 160 * unit];
      let best = Infinity;
      for (const el of document.querySelectorAll("main *, [data-bottom-nav]")) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        if (body.dataset.on === "top" && x >= r.left - 2 && x <= r.right + 2) best = Math.min(best, Math.abs(r.top - y));
        if (body.dataset.on === "side" && y >= r.top - 6 && y <= r.bottom + 6) best = Math.min(best, Math.abs(r.left - x), Math.abs(r.right - x));
      }
      return best;
    });
  // a phone keeps his place to «اليوم» and the chat
  const paths = page.viewportSize()!.width < 640 ? ["/dashboard/", "/chat/"] : ["/community/", "/transcript/"];
  for (const path of paths) {
    await page.goto(path);
    await expect(fox(page)).toBeVisible();
    for (const dy of [0, 500, 500, -700]) {
      await page.evaluate((d) => scrollBy(0, d), dy);
      await page.waitForTimeout(400);
      for (let i = 0; i < 8; i++) {
        const g = await gap();
        if (g !== null) expect(g).toBeLessThan(4);
        await page.waitForTimeout(120);
      }
    }
  }
});
