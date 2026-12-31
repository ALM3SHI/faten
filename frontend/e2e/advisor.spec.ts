import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("advisor: set goals, get a grounded plan, compare paths, check a schedule", async ({ page }) => {
  await signIn(page);
  await page.goto("/advisor/");
  await expect(page.getByRole("heading", { name: "المرشد الأكاديمي" })).toBeVisible();

  // Saved settings exist but no run yet → the student starts the analysis.
  await page.getByRole("button", { name: "حلّل وضعي" }).click();
  // the decision comes first: the failed gatekeeper course on top, one reason on its row, the rest behind it
  await expect(page.getByRole("heading", { name: /سجّل في الفصل الثاني 1448/ })).toBeVisible();
  const first = page.getByRole("listitem").filter({ hasText: "CS1701" }).first();
  await expect(first).toContainText("تعيده أول");
  await expect(first.getByText("إعادة مقرر لم تجتزه بعد")).toBeHidden();
  await first.locator("summary").click();
  await expect(first.getByText("إعادة مقرر لم تجتزه بعد")).toBeVisible();
  // the exact GPA what-if answers a press
  await page.getByRole("radio", { name: "A+", exact: true }).click();
  await expect(page.getByText("2.29")).toBeVisible();

  await page.getByRole("tab", { name: "وضعك" }).click();
  // GPA 1.62 with no published program threshold → warning status is not claimed either way.
  await expect(page.getByText("الإنذار الأكاديمي: غير محسوم")).toBeVisible();
  await expect(page.getByText("شرط التخرج")).toBeVisible();
  await expect(page.getByText("علوم الحاسب الآلي").first()).toBeVisible();

  // Graduation paths and the impossible target.
  await expect(page.getByRole("radio", { name: /التعافي.*المقترح لك/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /الأسرع تخرجاً/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "مستحيل رياضياً" })).toBeVisible();

  // Risks are labelled fact vs estimate; sources are linked.
  await expect(page.getByText(/حقيقة من سجلك/).first()).toBeVisible();
  await page.getByRole("tab", { name: "الأدلة واللي ما نعرفه" }).click();
  await expect(page.getByRole("link", { name: "صفحة الخطة الرسمية" })).toHaveAttribute("href", "https://uqu.edu.sa/App/Degrees/478");
  await expect(page.getByRole("heading", { name: "ما لا نعرفه وأثره على التوصية" })).toBeVisible();
  await page.getByText(/الوثائق الرسمية المستخدمة/).click();
  await expect(page.getByRole("link", { name: /CS3809 Software Implementation Systems/ })).toBeVisible();
  await expect(page.getByText(/لا تنطبق على الخطة الحالية/).first()).toBeVisible();

  // Schedule check rejects a same-term prerequisite.
  await page.getByRole("button", { name: /افحصه قبل ما تسجّل/ }).click();
  await page.getByLabel("رموز المقررات").fill("cs1704, cs2105");
  await page.getByRole("button", { name: /^افحص \(/ }).click();
  await expect(page.getByText("الجدول يخالف قواعد التسجيل")).toBeVisible();

  // Instructors: no verified ratings → no pick; the team's analysed profiles are shown separately.
  await page.getByRole("tab", { name: "المحاضرون" }).click();
  await expect(page.getByText(/مقررات خطتك التي لدينا تحليل لمحاضريها/)).toBeVisible();
  await page.getByRole("button", { name: "اعرض الأدلة" }).click();
  await expect(page.getByText("لا نرشّح أحداً").first()).toBeVisible();
  const card = page.getByRole("article").first();
  await expect(card).toBeVisible();
  await card.getByText("التفاصيل ودليل النجاة").click();
  await expect(card.getByText("دليل النجاة", { exact: true })).toBeVisible();

  // Follow-up question falls back to the computed summary when the AI strays.
  await page.getByRole("tab", { name: "اسأل المرشد" }).click();
  await page.getByLabel("سؤالك").fill("ليش أعيد CS1701 أول؟");
  await page.getByRole("button", { name: "أرسل السؤال" }).click();
  await expect(page.getByText(/هذا الملخص المحسوب/)).toBeVisible();
});

test("advisor is part of «فطن» and requires sign-in", async ({ page }) => {
  await page.goto("/advisor/");
  await expect(page).toHaveURL(/login/);
});
