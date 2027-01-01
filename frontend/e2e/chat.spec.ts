import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** An account that gives back the conversations it was sent, as the real one does; the mock server forgets them. */
async function rememberChats(page: Page) {
  const saved = new Map<string, unknown>();
  await page.route("**/api/workspace/chats/*", (route) => {
    const thread = route.request().postDataJSON() as { id?: string } | null;
    if (thread) saved.set(decodeURIComponent(route.request().url().split("/").pop()!), thread);
    return route.fulfill({ json: { success: true } });
  });
  await page.route(/\/api\/workspace$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.chats = { threads: [...saved].map(([id, t]) => ({ ...(t as object), id })) };
    return route.fulfill({ response, json });
  });
}

test("chat streams an answer from the agent", async ({ page }) => {
  await signIn(page);
  await page.goto("/chat/");
  const input = page.getByRole("textbox").last();
  await input.fill("متى اختباري الجاي؟");
  await input.press("Enter");
  await expect(page.getByText("متى اختباري الجاي؟").first()).toBeVisible();
  await expect(page.getByText(/موعد اختبارك القادم في مادة الذكاء الاصطناعي/)).toBeVisible();
});

test("a regulation answer shows its source, and tapping it shows the article text", async ({ page }) => {
  await signIn(page);
  await page.goto("/chat/");
  const input = page.getByRole("textbox").last();
  await input.fill("متى يصير الحرمان؟");
  await input.press("Enter");

  const source = page.getByRole("button", { name: /عرض المصدر: المادة 14/ });
  await expect(source).toBeVisible();
  await source.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "المادة 14" })).toBeVisible();
  await expect(dialog.getByText(/يحرم من دخول الاختبار النهائي/)).toBeVisible();
  await expect(dialog.getByRole("link", { name: "المصدر الرسمي في موقع الجامعة" })).toHaveAttribute("href", "https://uqu.edu.sa/dadregis/151795");
});

test("فطن does the work in sight, step by step, and the answer keeps what it was made of", async ({ page }) => {
  await signIn(page);
  await page.goto("/chat/");
  await page.getByRole("textbox", { name: "اسأل فطن" }).fill("كم باقي لي غياب في الشبكات؟");
  await page.keyboard.press("Enter");
  const work = page.getByRole("status", { name: "فطن يشتغل" });
  await expect(work).toContainText("أراجع جدولك");
  await expect(work).toContainText("أحسب غيابك «شبكات الحاسب»");
  await expect(page.getByText("باقي لك غيابين")).toBeVisible({ timeout: 15_000 });
  await expect(work).toHaveCount(0);
  const trace = page.getByText(/فطن راجع:/);
  await expect(trace).toContainText("جدولك، غيابك، اللوائح");
  await trace.click();
  await expect(page.getByText("«الغياب»")).toBeVisible();
  await expect(page.getByRole("group", { name: "أسئلة تكمّل" }).getByRole("button")).toHaveCount(2);
});

test("a date answer cites the academic calendar", async ({ page }) => {
  await signIn(page);
  await page.goto("/chat/");
  const input = page.getByRole("textbox").last();
  await input.fill("متى الاختبارات النهائية؟");
  await input.press("Enter");

  const source = page.getByRole("button", { name: /عرض المصدر: الاختبارات النهائية — التقويم الأكاديمي/ });
  await expect(source).toBeVisible();
  await source.click();
  await expect(page.getByRole("dialog").getByText("الاختبارات النهائية: 27 Dec 2026 - 07 Jan 2027 (18/07 - 29/07/1448هـ)")).toBeVisible();
});

test("a planning question gets a way into «المرشد»", async ({ page }) => {
  await signIn(page);
  await page.goto("/chat/");
  const input = page.getByRole("textbox").last();
  await input.fill("وش أسجّل الفصل الجاي؟");
  await input.press("Enter");
  const handoff = page.getByRole("link", { name: /فتح المرشد الأكاديمي/ });
  await expect(handoff).toBeVisible();
  await handoff.click();
  await expect(page).toHaveURL(/\/advisor\/?$/);
});

test("an answer on its way can be stopped, and the chat goes on", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/chat/stream", () => {}); // the server is at it, and says nothing
  await page.goto("/chat/");
  const box = page.getByRole("textbox", { name: "اسأل فطن" });
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await page.getByRole("button", { name: "وقّف الرد" }).click();
  await expect(page.getByText("وقّفته. اسألني متى ما تبي.")).toBeVisible();
  await page.unroute("**/api/chat/stream");
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await expect(page.getByText(/27 ديسمبر 2026/).first()).toBeVisible();
});

test("an answer that comes after another conversation was opened is not shown in it", async ({ page }) => {
  await signIn(page);
  let go: () => void = () => {};
  const wait = new Promise<void>((r) => (go = r));
  await page.route("**/api/chat/stream", async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto("/chat/");
  const box = page.getByRole("textbox", { name: "اسأل فطن" });
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await page.getByRole("button", { name: "سجل الدردشات" }).click();
  await page.getByRole("button", { name: /محادثة جديدة|دردشة جديدة/ }).click();
  go();
  await expect(page.getByRole("group", { name: "ابدأ من هنا" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText(/27 ديسمبر 2026/)).toHaveCount(0);
  // it is in the history, where it was asked
  await page.getByRole("button", { name: "سجل الدردشات" }).click();
  await expect(page.getByRole("dialog", { name: "سجل الدردشات" }).getByRole("button", { name: /^متى الاختبارات النهائية؟/ })).toBeVisible();
});

test("a question after a reload starts its own conversation; deleting all asks, and Enter does not", async ({ page }) => {
  await signIn(page);
  await rememberChats(page);
  await page.goto("/chat/");
  const box = page.getByRole("textbox", { name: "اسأل فطن" });
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await expect(page.getByText(/27 ديسمبر 2026/).first()).toBeVisible();
  await page.reload();
  await box.fill("كم باقي لي غياب؟");
  await box.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "وصل الجواب" })).toBeAttached();

  const list = page.getByRole("dialog", { name: "سجل الدردشات" });
  await page.getByRole("button", { name: "سجل الدردشات" }).click();
  await expect(list.getByRole("button", { name: /^متى الاختبارات النهائية؟/ })).toBeVisible();
  await expect(list.getByRole("button", { name: /^كم باقي لي غياب؟/ })).toBeVisible();
  // the keyboard stays in the list, and goes back to where it was
  await page.keyboard.press("Shift+Tab");
  expect(await list.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "سجل الدردشات" })).toBeFocused();

  await page.getByRole("button", { name: "الإعدادات" }).click();
  await page.getByRole("menuitem", { name: "حذف كل المحادثات" }).click();
  await expect(page.getByRole("dialog", { name: "حذف كل المحادثات" }).getByRole("button", { name: "إلغاء" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "سجل الدردشات" }).click();
  await expect(list.getByRole("button", { name: /^كم باقي لي غياب؟/ })).toBeVisible();
});

test("a page closed while فطن is still answering keeps the question", async ({ page }) => {
  await signIn(page);
  await rememberChats(page);
  await page.route("**/api/chat/stream", () => {});
  await page.goto("/chat/");
  const box = page.getByRole("textbox", { name: "اسأل فطن" });
  await box.fill("متى الاختبارات النهائية؟");
  await box.press("Enter");
  await expect(page.getByRole("button", { name: "وقّف الرد" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "سجل الدردشات" }).click();
  await expect(page.getByRole("dialog", { name: "سجل الدردشات" }).getByRole("button", { name: /^متى الاختبارات النهائية؟/ })).toBeVisible();
});
