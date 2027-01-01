import { expect, test, type Page } from "@playwright/test";
import { TINY_PDF, readFirestore, seedFirestore, signIn } from "./helpers";

/** One plan: reviews before exams live in the week, and a session opens its lecture. */

const inDays = (n: number) => {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const REVIEW = "مراجعة للاختبار: قواعد البيانات";
const student = (uid: string) => ({ uid, email: `${uid}@test.local`, displayName: "عمر", emailVerified: true });

/** Two days before the exam: a review falls on today whatever the weekday. */
async function withExam(page: Page, uid: string) {
  await seedFirestore(page, { [`users/${uid}/exams/e1`]: { subject: "قواعد البيانات", course_code: "CS3302", exam_type: "final", date: inDays(2), time: "10:00", done: false } });
  await signIn(page, student(uid));
}

test("a review ticked on the exams page is done in the week, and saved with the exam", async ({ page }, info) => {
  const uid = `plan-a-${info.project.name}`;
  await withExam(page, uid);
  await page.goto("/time/");
  const tick = page.getByRole("button", { name: `تم: ${REVIEW}` });
  await expect(tick).toBeVisible();
  // it follows the exam: nothing of its own to edit or delete
  await expect(page.getByRole("button", { name: `تعديل ${REVIEW}` })).toHaveCount(0);
  await expect(page.getByText(/أنجزت 0 من \d+ (جلسة|جلسات) هذا الأسبوع/)).toBeVisible();

  await page.goto("/exams/");
  await expect(page.getByText(/موزّعة حول جلسات أسبوعك/)).toBeVisible();
  const row = page.locator("#exam-plan-days > li").first().getByRole("button", { name: /قواعد البيانات/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await readFirestore(page))[`users/${uid}/exams/e1`].studied).toEqual({ [inDays(0)]: expect.any(Number) });

  await page.goto("/time/");
  await expect(page.getByRole("button", { name: `إلغاء إنجاز ${REVIEW}` })).toBeVisible();
  await expect(page.getByText(/أنجزت 1 من \d+ (جلسة|جلسات) هذا الأسبوع/)).toBeVisible();
});

test("the weekly plan and the reviews share the day", async ({ page }, info) => {
  await withExam(page, `plan-b-${info.project.name}`);
  await page.goto("/time/");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  await expect(page.getByText(/أنجزت 0 من \d+ (جلسة|جلسات) هذا الأسبوع/)).toBeVisible();
  await expect(page.getByRole("button", { name: `تم: ${REVIEW}` })).toBeVisible();
  // building the week keeps the review; the course's page and the day show it too
  await page.goto("/course/?code=CS3302");
  await expect(page.getByRole("region", { name: "جلسات المذاكرة" })).toContainText(REVIEW);
  await page.goto("/dashboard/");
  await expect(page.getByRole("region", { name: "اليوم" })).toContainText(REVIEW);
});

test("«ابدأ» opens the course's lecture, and the lesson finishes the session", async ({ page }, info) => {
  await withExam(page, `plan-c-${info.project.name}`);
  await page.goto("/study/?course=CS3302");
  await page.locator("#study-file").setInputFiles({ name: "ds.pdf", mimeType: "application/pdf", buffer: TINY_PDF });
  await page.getByRole("button", { name: "ابدأ الدرس" }).click();
  await expect(page).toHaveURL(/\/tutor/);
  await expect(page.getByRole("region", { name: "جلستك من الخطة" })).toHaveCount(0); // not opened from the plan

  await page.goto("/time/");
  await page.locator("article", { hasText: REVIEW }).getByRole("button", { name: "ابدأ" }).click();
  await expect(page).toHaveURL(/\/tutor\/?\?lecture=/);
  const planned = page.getByRole("region", { name: "جلستك من الخطة" });
  await expect(planned).toContainText(REVIEW);
  await planned.getByRole("button", { name: "خلّصتها" }).click();
  await expect(planned).toHaveCount(0);
  await page.goto("/time/");
  await expect(page.getByRole("button", { name: `إلغاء إنجاز ${REVIEW}` })).toBeVisible();
});

test("without a lecture the timer opens, with the way to the course", async ({ page }, info) => {
  await withExam(page, `plan-d-${info.project.name}`);
  await page.goto("/time/");
  await page.locator("article", { hasText: REVIEW }).getByRole("button", { name: "ابدأ" }).click();
  await expect(page).toHaveURL(/\/pomodoro\/?$/);
  await expect(page.getByRole("heading", { name: REVIEW })).toBeVisible();
  await page.getByRole("link", { name: "محاضرات المادة" }).click();
  await expect(page).toHaveURL(/\/course\/?\?code=CS3302$/);
});

test("the daily time is saved with the preferences", async ({ page }, info) => {
  await withExam(page, `plan-e-${info.project.name}`);
  await page.goto("/exams/");
  const saved = page.waitForRequest((r) => r.method() === "PATCH" && r.url().includes("/api/workspace/profile") && (r.postData() ?? "").includes('"dailyStudyMinutes":60'));
  await page.getByLabel("وقتي اليومي").selectOption("60");
  await saved;
  await expect(page.getByLabel("وقتي اليومي")).toHaveValue("60");
});
