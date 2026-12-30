import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";
import { makePdf, schedulePdf, transcriptPdf } from "./pdf";

/** A transcript or timetable given in the chat: read, confirmed, then used by the whole site. */

const SLOTS = [
  { course_code: "CS3301", course_name: "الذكاء الاصطناعي", day: "الأحد", start_time: "08:00", end_time: "09:40", type: "نظري", room: "", building: "" },
  { course_code: "CS4401", course_name: "أمن المعلومات", day: "الإثنين", start_time: "13:00", end_time: "14:40", type: "نظري", room: "", building: "" },
  { course_code: "CS4401", course_name: "أمن المعلومات", day: "الأربعاء", start_time: "13:00", end_time: "14:40", type: "عملي", room: "", building: "" },
];

async function openChat(page: Page, { verified = true } = {}) {
  await signIn(page);
  await page.route("**/api/community/verification", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { verified, count: 0, verifiedAt: null } : { verified: true, count: 5, verifiedAt: null } }),
  );
  await page.goto("/chat/");
  await expect(page.getByRole("button", { name: "أرفق سجلك أو جدولك (PDF)" })).toBeVisible();
}

async function attach(page: Page, name: string, buffer: Buffer) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "أرفق سجلك أو جدولك (PDF)" }).click();
  await (await chooser).setFiles({ name, mimeType: "application/pdf", buffer });
  await expect(card(page)).toBeVisible();
  // The first file also loads the PDF reader, slow when many tests share the machine.
  await expect(card(page).getByText(/^أقرأ الملف|^هذا جدول محاضراتك/)).toHaveCount(0, { timeout: 20_000 });
}

const card = (page: Page) => page.getByRole("region", { name: "الملف اللي أرسلته" });

/** Any request that carries the file itself. */
function watchUploads(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.headers()["content-type"]?.includes("multipart/form-data")) sent.push(new URL(r.url()).pathname);
  });
  return sent;
}

test("a transcript is read on the device, saved only after «ثبّته», and the site reads it", async ({ page }) => {
  await openChat(page);
  const sent = watchUploads(page);
  await attach(page, "record.pdf", transcriptPdf());
  await expect(card(page).getByText("تبغاني أثبّته بدل سجلك المحفوظ، ويقرأ منه الموقع كله؟")).toBeVisible();
  await expect(card(page).getByText("3.67")).toBeVisible();
  await expect(card(page).getByText(/انتبه/)).toHaveCount(0);

  const saved = page.waitForRequest((r) => r.url().endsWith("/api/workspace/transcript") && r.method() === "PATCH");
  await card(page).getByRole("button", { name: "إيه، ثبّته" }).click();
  await expect(page.getByText(/ثبّتت سجلك: معدلك 3.67، 5 مواد مكتملة/)).toBeVisible();
  expect((await saved).postDataJSON().completedCourses).toHaveLength(5);
  expect(sent).toEqual([]);

  await page.getByRole("link", { name: /فتح السجل الأكاديمي/ }).click();
  await expect(page).toHaveURL(/\/transcript/);
  await expect(page.getByText("3.67")).toBeVisible();
});

test("«لا» changes nothing", async ({ page }) => {
  await openChat(page);
  const written: string[] = [];
  page.on("request", (r) => void (r.method() === "PATCH" && written.push(new URL(r.url()).pathname)));
  await attach(page, "record.pdf", transcriptPdf());
  await card(page).getByRole("button", { name: "لا", exact: true }).click();
  await expect(page.getByText("تمام، ما غيّرت شي في سجلك.")).toBeVisible();
  // the conversation reaches the account; the record in it is not touched
  await expect.poll(() => written.some((p) => p.includes("/chats/"))).toBe(true);
  expect(written.filter((p) => /transcript|profile/.test(p))).toEqual([]);
  const gpa = await page.evaluate(() => JSON.parse(localStorage.getItem("uqu_transcript_v1") ?? "{}").state.gpa);
  expect(gpa).toBe(3.56);
});

test("someone else's transcript and an older one are pointed out before saving", async ({ page }) => {
  await openChat(page);
  await attach(page, "friend.pdf", transcriptPdf({ studentId: "442999999", nameEn: "SAAD FAHAD" }));
  await expect(card(page).getByText(/الاسم أو الرقم الجامعي في هذا السجل غير اللي في حسابك/)).toBeVisible();
  await attach(page, "old.pdf", transcriptPdf({ courses: 2 }));
  await expect(card(page).getByText(/سجلك المحفوظ فيه مواد أكثر \(4 مقابل 2\)/)).toBeVisible();
});

test("a timetable is shown for review, and typing «ايه ثبته» saves it", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/schedule/analyze-vision", (route) => route.fulfill({ json: { schedule: SLOTS } }));
  let asked = 0;
  page.on("request", (r) => void (r.url().includes("/api/chat") && asked++));
  await attach(page, "schedule.pdf", schedulePdf());
  await expect(card(page).getByText(/لقيت 3 محاضرات/)).toBeVisible();
  await expect(card(page).getByText(/بيحل محل جدولك المحفوظ/)).toBeVisible();

  const input = page.getByRole("textbox", { name: "اسأل فطن" });
  const saved = page.waitForRequest((r) => r.url().endsWith("/api/workspace/schedule") && r.method() === "PATCH");
  await input.fill("ايه ثبته");
  await input.press("Enter");
  await expect(page.getByText(/ثبّتت جدولك: 3 محاضرات/)).toBeVisible();
  expect(asked).toBe(0);
  expect((await saved).postDataJSON().schedule).toHaveLength(3);
  await page.getByRole("link", { name: /فتح الجدول/ }).click();
  await expect(page.getByText(/3 محاضرات محفوظة/)).toBeVisible();
});

test("an unclear file is not sent anywhere until the student says it is a timetable", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/schedule/analyze-vision", (route) => route.fulfill({ json: { schedule: [] } }));
  const sent = watchUploads(page);
  await attach(page, "scan.pdf", makePdf([[]]));
  await expect(card(page).getByText(/هو جدول محاضراتك؟/)).toBeVisible();
  expect(sent).toEqual([]);
  await card(page).getByRole("button", { name: "إيه، هذا جدولي" }).click();
  await expect(card(page).getByText(/ما لقيت في الملف سجل أكاديمي ولا جدول/)).toBeVisible();
  expect(sent).toEqual(["/api/schedule/analyze-vision"]);
});

test("a lecture is recognised as neither, and never uploaded", async ({ page }) => {
  await openChat(page);
  const sent = watchUploads(page);
  await attach(page, "lecture.pdf", makePdf(Array.from({ length: 6 }, (_, i) => [[30, 800, `Slide ${i + 1}`]])));
  await expect(card(page).getByRole("link", { name: "ذاكر محاضرة" })).toHaveAttribute("href", /\/study/);
  expect(sent).toEqual([]);
});

test("the same file can verify the record for course reviews", async ({ page }) => {
  await openChat(page, { verified: false });
  await attach(page, "record.pdf", transcriptPdf());
  await card(page).getByRole("button", { name: "إيه، ثبّته" }).click();
  await expect(card(page).getByText(/أوثّق سجلك من نفس الملف/)).toBeVisible();
  const post = page.waitForRequest((r) => r.url().endsWith("/api/community/verification") && r.method() === "POST");
  await card(page).getByRole("button", { name: "وثّقه" }).click();
  await post;
  await expect(page.getByText("تم توثيق سجلك: 5 مادة.")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});
