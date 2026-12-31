import { expect, test } from "@playwright/test";
import { TINY_PDF, readFirestore, seedFirestore, signIn } from "./helpers";

/** «موادي»: one page per course, reading what the student already gave elsewhere. */

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const DB = "قواعد البيانات";
// one student per test: the mock server keeps lectures per account
const student = (uid: string) => ({ uid, email: `${uid}@test.local`, displayName: "عمر", emailVerified: true });

test("the list opens a course that already knows its exam, times and absences", async ({ page }, info) => {
  const uid = `course-a-${info.project.name}`;
  await seedFirestore(page, { [`users/${uid}/exams/e1`]: { subject: DB, course_code: "CS 3302", exam_type: "midterm", date: inDays(4), time: "10:00", done: false } });
  await signIn(page, student(uid));
  await page.goto("/course/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("موادي");
  const row = page.getByRole("link", { name: new RegExp(`${DB}.*اختبار بعد 4 أيام`) });
  await row.click();
  await expect(page).toHaveURL(/\/course\/?\?code=CS3302$/);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(DB);
  const crumb = page.getByRole("navigation", { name: "مسار الصفحة" });
  await expect(crumb.locator("[aria-current=page]")).toHaveText(DB);
  await expect(page.getByRole("region", { name: "الاختبارات" })).toContainText("فصلي");
  await expect(page.getByRole("region", { name: "أوقات المحاضرات" })).toContainText("الثلاثاء 10:00 ص");
  await expect(page.getByRole("region", { name: "أثرها على معدلك" })).toContainText("3.62"); // the same as «محاكي المعدل»: the term's other course counts as the GPA of today
  await page.getByRole("button", { name: "سجّل غياب" }).click();
  await page.getByRole("button", { name: "بدون عذر", exact: true }).click();
  await expect(page.getByRole("button", { name: "السجل (1)" })).toBeVisible();

  // the same absence is on «الغياب», and its name leads back
  await page.goto("/attendance/");
  await expect(page.getByRole("button", { name: "السجل (1)" })).toBeVisible();
  await page.getByRole("link", { name: DB }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(DB);
  await crumb.getByRole("link", { name: "موادي" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("موادي");
});

test("an exam added from the course is saved for that course", async ({ page }, info) => {
  const uid = `course-b-${info.project.name}`;
  await signIn(page, student(uid));
  await page.goto("/course/?code=CS3302");
  await page.getByRole("button", { name: "أضف اختبار" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("المادة")).toHaveValue("CS3302");
  await dialog.getByLabel("التاريخ").fill(inDays(6));
  await dialog.getByRole("button", { name: "إضافة الاختبار" }).click();
  await expect(page.getByRole("region", { name: "الاختبارات" })).toContainText("بعد 6 أيام");
  await expect
    .poll(async () => Object.entries(await readFirestore(page)).find(([k]) => k.startsWith(`users/${uid}/exams/`))?.[1].course_code)
    .toBe("CS3302");
});

test("a lecture uploaded from the course shows on its page, and can be moved", async ({ page }, info) => {
  await signIn(page, student(`course-c-${info.project.name}`));
  await page.goto("/course/?code=CS3302");
  const lectures = page.getByRole("region", { name: "المحاضرات", exact: true });
  await lectures.getByRole("link", { name: "ارفع محاضرة" }).click();
  await page.locator("#study-file").setInputFiles({ name: "ds.pdf", mimeType: "application/pdf", buffer: TINY_PDF });
  await expect(page.getByLabel("لأي مادة؟")).toHaveValue("CS3302");
  await page.getByRole("button", { name: "ابدأ الدرس" }).click();
  await expect(page).toHaveURL(/\/tutor/);

  await page.goto("/course/?code=CS3302");
  await expect(lectures.getByText("هياكل البيانات: المكدس والطابور")).toBeVisible();
  await lectures.getByRole("combobox", { name: /^مادة/ }).selectOption("CS3301");
  await expect(lectures.getByText("ما رفعت محاضرات لهذه المادة")).toBeVisible();
  await page.goto("/course/?code=CS3301");
  await expect(lectures.getByText("هياكل البيانات: المكدس والطابور")).toBeVisible();

  // unlinked, it is offered again and one tap puts it back
  await lectures.getByRole("combobox", { name: /^مادة/ }).selectOption("");
  await lectures.getByText("ملفات ما حدّدت مادتها (1)").click();
  await lectures.getByRole("button", { name: /^أضف .* للمادة$/ }).click();
  await expect(lectures.getByText("ملفات ما حدّدت مادتها")).toHaveCount(0);
  await expect(lectures.getByText("0/2 متقن")).toBeVisible();
});

test("the file name chooses the course when it states one", async ({ page }, info) => {
  await signIn(page, student(`course-d-${info.project.name}`));
  await page.goto("/study/");
  const pick = page.locator("#study-file");
  await pick.setInputFiles({ name: "CS3301_ch2.pdf", mimeType: "application/pdf", buffer: TINY_PDF });
  await expect(page.getByLabel("لأي مادة؟")).toHaveValue("CS3301");
  await page.getByRole("button", { name: "اختر ملفاً آخر" }).click();
  await pick.setInputFiles({ name: "Chapter 2.pdf", mimeType: "application/pdf", buffer: TINY_PDF });
  await expect(page.getByLabel("لأي مادة؟")).toHaveValue("");
});

test("an unknown course says so and leads to the list", async ({ page }, info) => {
  await signIn(page, student(`course-e-${info.project.name}`));
  await page.goto("/course/?code=XX9999");
  await expect(page.getByText("ما لقينا هذه المادة")).toBeVisible();
  await page.getByRole("link", { name: "كل موادي" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("موادي");
});
