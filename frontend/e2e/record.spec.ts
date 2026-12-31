import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** What the student gave once is read everywhere, and never asked for again. */

interface Workspace {
  profile: { basic: Record<string, unknown>; goals: Record<string, unknown> };
  transcript: { completedCourses: unknown[]; currentCourses: unknown[] };
}

/** The mock account, changed the way the test needs it. */
async function withWorkspace(page: Page, change: (w: Workspace) => void) {
  await page.route(/\/api\/workspace$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = (await response.json()) as Workspace;
    change(json);
    return route.fulfill({ response, json });
  });
}

test("the transcript page shows the saved record and analyzes it without a new upload", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/transcript/analyze", (route) =>
    route.fulfill({ json: { analysis: { strengths: ["البرمجة"], needs_focus: ["هياكل البيانات"], recommendations: ["راجع الأساسيات"] } } }),
  );
  await page.goto("/transcript/");
  await expect(page.getByText(/سجلك محفوظ في حسابك/)).toBeVisible();
  await expect(page.getByText("3.56")).toBeVisible();
  await expect(page.getByRole("heading", { name: "ارفع سجلك الأكاديمي (PDF)" })).toHaveCount(0);

  const sent = page.waitForRequest("**/api/transcript/analyze");
  await page.getByRole("button", { name: "حلّل سجلي" }).click();
  expect((await sent).postDataJSON().completedCourses).toHaveLength(4);
  await expect(page.getByText("راجع الأساسيات")).toBeVisible();

  // replacing it stays one tap away, and can be cancelled
  await page.getByRole("button", { name: "حدّث السجل" }).click();
  await expect(page.getByRole("heading", { name: "ارفع سجلك الأكاديمي (PDF)" })).toBeVisible();
  await page.getByRole("button", { name: "رجوع لسجلي المحفوظ" }).click();
  await expect(page.getByText("3.56")).toBeVisible();
});

test("an empty profile reads the record, and so does the study plan", async ({ page }) => {
  await withWorkspace(page, (w) => {
    Object.assign(w.profile.basic, { name: "", major: "", studentId: "" });
    w.profile.goals.currentGpa = 0;
  });
  await signIn(page);
  await page.goto("/profile/");
  await expect(page.getByLabel("الاسم الكامل")).toHaveValue("عمر");
  await expect(page.getByLabel("التخصص الدراسي")).toHaveValue("علوم الحاسب");
  await expect(page.getByLabel("المعدل الحالي")).toHaveValue("3.56");

  await page.goto("/time/");
  const plan = page.waitForRequest("**/api/plan/generate-ai");
  await page.getByRole("button", { name: "ابنِ خطة الأسبوع" }).click();
  expect((await plan).postDataJSON().currentGpa).toBe(3.56);
});

test("finishing the setup between terms keeps the saved schedule", async ({ page }) => {
  await withWorkspace(page, (w) => {
    w.transcript.currentCourses = [];
  });
  await signIn(page);
  await page.goto("/profile/");
  await page.getByRole("button", { name: "عرض أو تعديل" }).click();
  const wizard = page.getByRole("dialog", { name: "معالج الإعداد الأكاديمي" });
  await wizard.getByRole("button", { name: "التالي", exact: true }).click();
  await wizard.getByRole("button", { name: "حفظ والذهاب للوحة القيادة" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/schedule/");
  await expect(page.getByText(/محاضرتان محفوظتان/)).toBeVisible();
});

test("the advisor sends a student without a record to upload it and expects them back", async ({ page }) => {
  await withWorkspace(page, (w) => {
    w.transcript.completedCourses = [];
    w.transcript.currentCourses = [];
  });
  await signIn(page);
  await page.goto("/advisor/");
  await expect(page.getByRole("link", { name: "ارفع سجلك الأكاديمي" })).toHaveAttribute("href", /\/transcript\/?\?next=\/advisor/);
});

test("the simulator: one press on a grade moves the answer kept above the courses", async ({ page }) => {
  await signIn(page);
  await page.goto("/gpa/");
  const sim = page.getByRole("region", { name: "وش تتوقع هالفصل؟" });
  const first = sim.getByRole("radiogroup").first();
  await expect(first.getByRole("radio", { name: "A", exact: true })).toBeChecked();
  const answer = sim.getByText("معدلك يصير").locator("..");
  const before = await answer.innerText();
  await first.getByRole("radio", { name: "D", exact: true }).click();
  await expect(first.getByRole("radio", { name: "D", exact: true })).toBeChecked();
  await expect(answer).not.toHaveText(before);
});
