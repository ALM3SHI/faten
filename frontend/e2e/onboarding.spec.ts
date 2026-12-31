import { expect, test, type Page } from "@playwright/test";
import { STUDENT, signIn } from "./helpers";

/** A student the server and Firestore know nothing of. */
async function newStudent(page: Page, uid: string) {
  await page.route(/\/api\/workspace$/, (route) => (route.request().method() === "GET" ? route.abort() : route.fulfill({ json: {} })));
  await signIn(page, { ...STUDENT, uid });
}

const SLOTS = [
  { course_code: "", course_name: "مهارات جامعية", day: "الأحد", start_time: "08:00", end_time: "08:50", type: "نظري", room: "1.042", building: "25" },
  { course_code: "MATH1101", course_name: "تفاضل وتكامل", day: "الإثنين", start_time: "10:00", end_time: "", type: "نظري" },
];
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("a new student with no file writes the timetable by hand, and the day knows it", async ({ page }) => {
  await newStudent(page, "e2e-new-hand");
  await page.goto("/dashboard/");
  // nothing stands between them and the first thing to do
  await expect(page.getByRole("heading", { name: /^أهلاً/ })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "أضفه: جدولك" }).click();
  await page.getByRole("button", { name: /اكتبه بيدك/ }).click();

  // what is missing is said beside it
  await page.getByRole("button", { name: "أضف المحاضرة" }).click();
  await expect(page.getByText("اكتب اسم المادة.")).toBeVisible();
  await expect(page.getByLabel("المادة")).toBeFocused();

  await page.getByLabel("المادة").fill("مقدمة في البرمجة");
  await page.getByRole("button", { name: "الأحد", exact: true }).click();
  await page.getByRole("button", { name: "الثلاثاء", exact: true }).click();
  await page.getByLabel("من", { exact: true }).fill("10:00");
  await expect(page.getByLabel("إلى", { exact: true })).toHaveValue("10:50");
  await page.getByRole("button", { name: "أضف المحاضرة" }).click();
  await expect(page.getByText("محاضرتين", { exact: true })).toBeVisible();

  // a half-typed week is still there after leaving
  await page.goto("/dashboard/");
  await page.goto("/schedule/");
  await page.getByRole("button", { name: /اكتبه بيدك/ }).click();
  await page.getByRole("button", { name: "احفظ الجدول" }).click();
  await expect(page.getByRole("heading", { name: "جدولك وصل" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ذكّرني قبل المحاضرة" })).toBeVisible();

  // typed by name only, it is a course like any other
  await page.goto("/course/");
  await expect(page.getByRole("link", { name: /مقدمة في البرمجة/ })).toBeVisible();
});

test("a photo of the timetable is reviewed before anything is saved", async ({ page }) => {
  await newStudent(page, "e2e-new-photo");
  await page.route("**/api/schedule/analyze-vision", (route) => route.fulfill({ json: { schedule: SLOTS } }));
  await page.goto("/schedule/");
  await page.locator('input[type="file"]').setInputFiles({ name: "table.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("heading", { name: "راجع اللي قريناه" })).toBeVisible();
  // one lecture's end could not be read: it is not saved like that
  const save = page.getByRole("button", { name: "احفظ الجدول" });
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "عدّل تفاضل وتكامل، الإثنين" }).click();
  await page.getByLabel("إلى", { exact: true }).fill("10:50");
  await page.getByRole("button", { name: "تم", exact: true }).click();
  await save.click();
  await expect(page.getByRole("heading", { name: "جدولك وصل" })).toBeVisible();
  await expect(page.getByText("مبنى 25، قاعة")).toBeVisible();
});

test("a file that is neither a PDF nor a photo never leaves the device", async ({ page }) => {
  await newStudent(page, "e2e-new-wrong");
  let sent = 0;
  await page.route("**/api/schedule/analyze-vision", (route) => { sent++; return route.fulfill({ json: { schedule: [] } }); });
  await page.goto("/schedule/");
  await page.locator('input[type="file"]').setInputFiles({ name: "table.docx", mimeType: "application/msword", buffer: PNG });
  await expect(page.getByRole("alert").filter({ hasText: "نقرأ PDF أو صورة" })).toBeVisible();
  expect(sent).toBe(0);
  // and both ways in are still there
  await expect(page.getByRole("button", { name: /اكتبه بيدك/ })).toBeVisible();
});

test("a silent server is not mistaken for a new student, and a new student is not told there is a fault", async ({ page }) => {
  await newStudent(page, "e2e-new");
  await page.goto("/dashboard/");
  // Firestore answered and holds nothing: she is new
  await expect(page.getByRole("heading", { name: /^أهلاً/ })).toBeVisible();
  await expect(page.getByText("ما قدرنا نجيب بياناتك")).toHaveCount(0);
  // the way in, not empty boxes: the timetable first, the record for who has one
  const steps = page.getByRole("region", { name: "عطني ثلاث أشياء" });
  await expect(steps.getByRole("listitem")).toHaveCount(3);
  await expect(steps.getByRole("link").first()).toHaveAttribute("href", /\/schedule/);
  await expect(steps.getByRole("link", { name: "ارفعه: سجلك الأكاديمي" })).toHaveAttribute("href", /\/transcript/);
  await expect(page.getByRole("heading", { name: "أسبوعك" })).toHaveCount(0);

  // neither answered: say so, and do not ask for anything again
  await page.evaluate(() => localStorage.setItem("e2e:firestore-down", "1"));
  await page.reload();
  // said only after the client has tried again a few times
  await expect(page.getByRole("alert").filter({ hasText: "ما قدرنا نجيب بياناتك" })).toBeVisible({ timeout: 15_000 });
});
