import { expect, test } from "@playwright/test";
import { STUDENT, TINY_PDF, signIn } from "./helpers";

// Motion: everything that moves is real content first, motion second. With
// reduced motion nothing may stay hidden.

test("reduced motion: the landing page stands still and everything on it is readable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("صار له فطن");
  expect(await page.evaluate(() => document.querySelector("main")!.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === Infinity && a.playState === "running").length)).toBe(0);
  for (const h of await page.getByRole("heading", { level: 2 }).all()) {
    await h.scrollIntoViewIfNeeded();
    await expect(h).toBeInViewport();
  }
});

test("the landing page walks through the day, and each hour's screen works", async ({ page }) => {
  await page.goto("/");
  const day = page.getByRole("region", { name: "يومك مع فطن" });
  const hours = day.getByRole("article");
  await expect(hours).toHaveCount(6);
  // on a wide window the clock at the foot walks there; on a phone one scrolls
  const clock = page.getByRole("navigation", { name: "ساعات اليوم" });
  const walks = await clock.isVisible();
  const at = async (i: number) => {
    if (walks) await clock.getByRole("button").nth(i).click();
    else await hours.nth(i).evaluate((e) => e.scrollIntoView());
    await expect(hours.nth(i).getByRole("heading")).toBeInViewport({ ratio: 1 });
    return hours.nth(i);
  };

  const today = await at(0);
  await expect(today.getByText("باقي لك مرتين")).toBeVisible();
  await today.getByRole("button", { name: "غبت" }).click();
  await expect(today.getByText("باقي لك مرة وحدة")).toBeVisible();

  const map = await at(1);
  await map.getByRole("button", { name: "المكتبة" }).click();
  await expect(map.getByRole("status")).toContainText("32 متر");

  const lesson = await at(2);
  await lesson.getByRole("button", { name: "الخطوة التالية" }).click();
  await expect(lesson.getByText(/نضيف 8/)).toBeVisible();

  const chat = await at(3);
  await chat.getByRole("button", { name: /المادة 14/ }).click();
  await expect(chat.getByRole("region", { name: "نص المادة 14" })).toContainText("بدون عذر عن (15%)");

  const week = await at(4);
  await week.getByRole("button", { name: "فاتني يوم الإثنين" }).click();
  await expect(week.getByRole("button", { name: /^الخميس: قواعد البيانات 45 دقيقة/ })).toBeVisible();

  const record = await at(5);
  await expect(record.getByText("3.64")).toBeVisible();
  for (const course of ["قواعد البيانات", "قواعد البيانات", "الذكاء الاصطناعي", "شبكات الحاسب"]) await record.getByRole("button", { name: `ارفع تقدير ${course}` }).click();
  await expect(record.getByText("وصلت هدفك")).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("«وين القاعة؟» on the landing page goes to the map, and the keyboard brings its hour with it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "امشِ يومك معه" }).click();
  await expect(page.getByRole("heading", { name: "تصحى وأنت عارف يومك" })).toBeInViewport();
  await page.getByRole("link", { name: "وين القاعة؟" }).click();
  await expect(page.getByRole("heading", { name: "تعرف طريقك للقاعة" })).toBeInViewport();
  await page.getByRole("link", { name: "ذاكر محاضرة" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("heading", { name: "المحاضرة تنشرح قدامك" })).toBeInViewport();
});

test("the GPA counts up and lands on the exact value", async ({ page }) => {
  await signIn(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/record/");
  await expect(page.getByText("3.56").first()).toBeVisible();
});

test("«وضع السبورة» puts the lesson on a chalkboard and is remembered", async ({ page }) => {
  await signIn(page, { ...STUDENT, uid: `e2e-board-${test.info().project.name}` });
  await page.goto("/study/");
  await page.locator("#study-file").setInputFiles({ name: "ds.pdf", mimeType: "application/pdf", buffer: TINY_PDF });
  await page.getByRole("button", { name: "ابدأ الدرس" }).click();
  await expect(page.getByText("خريطة المحاضرة: هياكل البيانات: المكدس والطابور")).toBeVisible();

  const toggle = page.getByRole("button", { name: /السبورة/ });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".board-mode")).toBeVisible();
  // the lesson text is still there, now in chalk
  await expect(page.locator(".board-mode").getByText("خريطة المحاضرة: هياكل البيانات: المكدس والطابور")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /السبورة/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".board-mode")).toBeVisible();
});
