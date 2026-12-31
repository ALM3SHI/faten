import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// One worker at a time: the mock API keeps the student's review in memory.
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page, request }) => {
  await request.post("http://localhost:8787/__reset");
  await signIn(page);
});

test("course reviews: browse, read a tip, then write and delete your own", async ({ page }) => {
  await page.goto("/community/");
  await expect(page.getByRole("heading", { name: "تقييمات المواد", level: 1 })).toBeVisible();
  await expect(page.getByText("2 من 2 ينصحون فيها")).toBeVisible();

  // a course from the student's own record can be reviewed
  await page.getByRole("button", { name: /CS1101 مقدمة في البرمجة/ }).first().click();
  await expect(page.getByText("ركّز على حل التمارين كل أسبوع.")).toBeVisible();

  const four = page.getByRole("button", { name: "4 من 5" });
  await expect(four).toHaveCount(3); // difficulty, workload, usefulness
  for (let i = 0; i < 3; i++) await four.nth(i).click();
  await page.getByRole("button", { name: "نعم" }).click();
  await page.getByPlaceholder(/نصيحتك للي بيدرسها/).fill("ابدأ المشروع بدري.");
  await page.getByRole("button", { name: /تقييم/ }).last().click();
  await expect(page.getByText("شكرًا! تقييمك يفيد زملاءك")).toBeVisible();
  await expect(page.getByText("ابدأ المشروع بدري.").first()).toBeVisible();

  await page.getByRole("button", { name: "حذف" }).click();
  await page.getByRole("dialog", { name: "حذف تقييمك" }).getByRole("button", { name: "احذفه" }).click();
  await expect(page.getByText("تم حذف تقييمك")).toBeVisible();
});

test("a course outside the verified transcript asks for the transcript, not a review", async ({ page }) => {
  await page.goto("/community/");
  await page.getByRole("button", { name: /MATH1101/ }).first().click();
  await expect(page.getByText("المادة مو موجودة في سجلك الموثّق")).toBeVisible();
  await expect(page.getByText("اختر ملف السجل الأكاديمي (PDF)")).toBeVisible();
  await expect(page.getByRole("button", { name: "4 من 5" })).toHaveCount(0);
});

test("reviews that did not load are not called missing, and Back closes an open course", async ({ page }) => {
  await page.route("**/api/community/courses?q=*", (route) => route.fulfill({ status: 500, json: { detail: "تعذّر التحميل" } }));
  await page.goto("/community/");
  await expect(page.getByText("ما قدرنا نجيب التقييمات")).toBeVisible();
  await expect(page.getByText(/كن أول واحد/)).toHaveCount(0);
  await page.unroute("**/api/community/courses?q=*");
  await page.getByRole("button", { name: "حاول مرة ثانية" }).click();
  await page.getByRole("button", { name: /CS1101 مقدمة في البرمجة/ }).first().click();
  await expect(page).toHaveURL(/\?course=CS1101/);
  await expect(page.getByText("ركّز على حل التمارين كل أسبوع.")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("2 من 2 ينصحون فيها")).toBeVisible();
});
