import { expect, test, type Page } from "@playwright/test";
import { STUDENT, signIn } from "./helpers";

/** What an answer did, proposes or found is a card to use, and nothing changes the week without a press. */

const plan = (page: Page) => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("uqu_ai_plan_v1") ?? "{}")?.state?.plan?.tasks?.map((t: { title: string }) => t.title) ?? []));
async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "اسأل فطن" }).fill(question);
  await page.keyboard.press("Enter");
}

// a student of its own for each: what one test saves another would read
test.beforeEach(async ({ page }, info) => {
  await signIn(page, { ...STUDENT, uid: `e2e-cards-${info.project.name}-${info.line}` });
  await page.goto("/chat/");
  await expect(page.getByRole("group", { name: "ابدأ من هنا" })).toBeVisible();
});

test("a proposed week changes nothing until «اعتمدها», and «تراجع» brings the old one back", async ({ page }) => {
  const before = await plan(page);
  await ask(page, "سوّ لي خطة مذاكرة لهذا الأسبوع");
  const card = page.getByRole("region", { name: "أسبوع أقترحه عليك" });
  await expect(card).toContainText("ما انحفظ للحين");
  await expect(card).toContainText("اختبارها بعد 4 أيام");
  expect(await plan(page)).toBe(before);

  await card.getByRole("button", { name: "عدّلها" }).click();
  await card.getByRole("button", { name: /^شيل الذكاء الاصطناعي/ }).click();
  await card.getByRole("button", { name: "اعتمد جلستين" }).click();
  const mine = page.getByRole("region", { name: "هذا أسبوعك الحين" });
  await expect(mine).toContainText("محفوظ في «وقتي»");
  expect(JSON.parse(await plan(page)).filter((t: string) => t.startsWith("مراجعة"))).toHaveLength(2);

  await mine.getByRole("button", { name: "تراجع" }).click();
  await expect(card).toContainText("رجّعت أسبوعك مثل ما كان.");
  expect(await plan(page)).toBe(before);
});

test("a week that changed since the proposal is not replaced without asking, and comes back whole", async ({ page }) => {
  await page.route("**/api/workspace", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const real = await (await route.fetch()).json();
    const own = { title: "جلستي", courseCode: "CS1", durationMinutes: 45, suggestedDay: "الأحد", suggestedTime: "20:00", priority: "medium", reason: "" };
    const dated = { ...own, title: "تسليم المشروع", targetDate: "2027-06-01", suggestedDay: "الثلاثاء" };
    await route.fulfill({ json: { ...real, plan: { plan: { overview: "", dailySummary: [], tasks: [own, dated] }, model: "m", generatedAt: "2026-10-01T00:00:00.000Z", completed: [] } } });
  });
  await page.reload();
  await expect.poll(() => plan(page)).toContain("جلستي");
  // the proposal counted no session to replace; there is one now
  await ask(page, "سوّ لي خطة مذاكرة لهذا الأسبوع");
  await page.getByRole("button", { name: "اعتمدها" }).click();
  await expect(page.getByText(/أسبوعك تغيّر بعد هذا الاقتراح/)).toBeVisible();
  expect(await plan(page)).toContain("جلستي");
  await page.getByRole("button", { name: "خلّ أسبوعي" }).click();
  expect(await plan(page)).toContain("جلستي");

  await page.getByRole("button", { name: "اعتمدها" }).click();
  await page.getByRole("button", { name: "استبدلها" }).click();
  await expect(page.getByRole("region", { name: "هذا أسبوعك الحين" })).toBeVisible();
  expect(await plan(page)).not.toContain("جلستي");
  // what was registered by date is not part of the week
  expect(await plan(page)).toContain("تسليم المشروع");
  await page.getByRole("button", { name: "تراجع" }).click();
  expect(JSON.parse(await plan(page))).toEqual(["جلستي", "تسليم المشروع"]);
});

test("an absence and an exam said in the chat can be taken back", async ({ page }) => {
  await ask(page, "سجّل غيابي في قواعد البيانات");
  const absence = page.getByRole("region", { name: "تسجيل غياب" });
  await expect(absence).toContainText("باقي لك غياب واحد");
  const entries = () => page.evaluate(() => JSON.parse(localStorage.getItem("uqu_attendance_v1") ?? "{}")?.state?.courses?.CS3302?.entries?.length ?? 0);
  expect(await entries()).toBe(1);
  await absence.getByRole("button", { name: "تراجع" }).click();
  await expect(absence).toContainText("تراجعت عنها");
  expect(await entries()).toBe(0);

  await ask(page, "عندي ميد قواعد البيانات");
  const exam = page.getByRole("region", { name: "تسجيل اختبار" });
  await expect(exam).toContainText("في نفس اليوم اختبار الذكاء الاصطناعي");
  await expect(page.getByRole("group", { name: "أسئلة تكمّل" }).getByRole("button", { name: "سوّ لي خطة لاختبار قواعد البيانات" })).toBeVisible();
  await exam.getByRole("button", { name: "تراجع" }).click();
  await expect(exam).toContainText("تراجعت عنها");
});

test("a day's lectures lead to the room, and a step that failed is not ticked", async ({ page }) => {
  await ask(page, "وش محاضراتي بكرة؟");
  const work = page.getByRole("status", { name: "فطن يشتغل" });
  await expect(work).toContainText("ما ضبطت");
  const day = page.getByRole("region", { name: "محاضرات الأربعاء" });
  await expect(day).toBeVisible({ timeout: 15_000 });
  await expect(work).toHaveCount(0);
  await expect(day.getByRole("link", { name: /قاعة 13/ })).toHaveAttribute("href", /target=Room_13/);
  // a room the map does not have is named, not linked
  await expect(day.getByText("B-204")).toBeVisible();
  await expect(day.getByRole("link")).toHaveCount(1);
});

test("a question that came in the address is asked, and taken off it", async ({ page }) => {
  await page.goto(`/chat/?query=${encodeURIComponent("متى اختباري الجاي؟")}`);
  await expect(page.getByText(/موعد اختبارك القادم/)).toBeVisible();
  await expect(page).toHaveURL(/\/chat\/?$/);
});
