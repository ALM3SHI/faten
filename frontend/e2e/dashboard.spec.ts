import { expect, test } from "@playwright/test";
import { readFirestore, seedFirestore, signIn } from "./helpers";
import { readFileSync } from "node:fs";

// Playwright runs from the frontend folder (playwright.config.ts).
const FIXTURE = JSON.parse(readFileSync("e2e/advisor-fixture.json", "utf8"));

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test("one strip of numbers on the home page opens «معدّلي»", async ({ page }) => {
  await page.goto("/dashboard/");
  await expect(page.getByRole("heading", { name: "أهلاً عمر" })).toBeVisible();
  const strip = page.getByRole("link", { name: "افتح معدّلي" });
  await expect(strip.getByText("3.56")).toBeVisible();
  await strip.click();
  await expect(page).toHaveURL(/\/record\/?$/);
});

test("«معدّلي» says whether the target can be reached, over the whole plan, and what each term did", async ({ page }) => {
  await page.goto("/record/");
  const reach = page.getByRole("region", { name: "معدلك" });
  await expect(reach.getByText("3.56")).toBeVisible();
  // (3.75 × 132 − 3.56 × 15) ÷ 117
  await expect(reach.getByText(/هدفك 3\.75 ممكن/)).toBeVisible();
  await expect(reach.getByText(/تحتاج متوسط 3\.78 في اللي باقي لك، 117 ساعة/)).toBeVisible();
  await expect(page.getByRole("region", { name: "فصولك" }).getByRole("listitem")).toHaveCount(3);
});

test("a target out of reach: said kindly, with nearer ones that are taken in one press", async ({ page }) => {
  await page.route(/\/api\/workspace$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.transcript.gpa = 2;
    json.transcript.completedCourses.forEach((c: { gradePoints: number; grade: string }) => Object.assign(c, { gradePoints: 2, grade: "C" }));
    json.profile.goals = { currentGpa: 2, targetGpa: 3.9 };
    return route.fulfill({ response, json });
  });
  await page.goto("/record/");
  const reach = page.getByRole("region", { name: "معدلك" });
  await expect(reach.getByText("أعلى معدل تقدر توصله 3.77.")).toBeVisible();
  await reach.getByRole("button", { name: /^خلّ هدفك 3\.50/ }).click();
  await expect(reach.getByText(/هدفك 3\.50 ممكن/)).toBeVisible();
  await expect(reach.getByRole("button", { name: /^المستهدف 3\.50/ })).toBeVisible();
});

test("earned-hours dialog uses the graduation summary", async ({ page }) => {
  await page.goto("/record/");
  await page.getByRole("button", { name: /^خلّصت \d+ من \d+ ساعة/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("تقدم الساعات")).toBeVisible();
  await expect(dialog.getByText("15 / 132 ساعة")).toBeVisible();
  await expect(dialog.getByText("مقدمة في البرمجة")).toBeVisible();
});

test("the target opens from its place on the picture, and says what a new one takes before it is saved", async ({ page }) => {
  await page.goto("/record/");
  await page.getByRole("button", { name: /^المستهدف/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("الحد الأقصى الممكن:")).toBeVisible();
  await dialog.getByLabel("المعدل المستهدف").fill("3.6");
  await expect(dialog.getByText("يحتاج متوسط 3.61 في الساعات الباقية.")).toBeVisible();
  await dialog.getByRole("button", { name: "حفظ" }).click();
  await expect(dialog.getByText(/صار هدفك 3\.60/)).toBeVisible();
});

test("today: what's next, the day in order, and the ask box", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-13T09:30:00+03:00") }); // a Tuesday, half an hour before the lecture
  await page.goto("/dashboard/");
  const next = page.getByRole("region", { name: /^التالي/ });
  await expect(next.getByText("قواعد البيانات")).toBeVisible();
  await expect(next.getByText("بعد 30 دقيقة")).toBeVisible();
  const day = page.getByRole("region", { name: "اليوم", exact: true });
  await expect(day.getByText("قواعد البيانات").first()).toBeVisible();
  await day.getByRole("link", { name: "الأسبوع كامل" }).click();
  await expect(page).toHaveURL(/\/time\/?$/);

  await page.goto("/dashboard/");
  await page.getByRole("searchbox").or(page.getByLabel("اسأل فطن")).first().fill("كم أغيب قبل الحرمان؟");
  await page.getByRole("button", { name: "اسأل", exact: true }).click();
  // the question goes along, and never in the address
  await expect(page).toHaveURL(/\/chat\/?$/);
  await expect(page.getByText("كم أغيب قبل الحرمان؟").first()).toBeVisible();
});

test("the day in one sentence and in order; absence is asked about only once a lecture has begun", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-13T09:30:00+03:00") });
  await page.goto("/dashboard/");
  await expect(page.getByText(/^عندك اليوم محاضرة/)).toBeVisible();
  const day = page.getByRole("region", { name: "اليوم", exact: true });
  await expect(day.getByText("قواعد البيانات").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "غبت" })).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-10-13T10:20:00+03:00"));
  await page.reload();
  await day.getByRole("button", { name: "غبت" }).click();
  await expect(day.getByText("سجّلتها بدون عذر")).toBeVisible();
  await day.getByRole("button", { name: "عندك عذر؟" }).click();
  await expect(day.getByText("غبت بعذر")).toBeVisible();
  await day.getByRole("button", { name: "تراجع" }).click();
  await expect(day.getByRole("button", { name: "غبت" })).toBeVisible();
});

test("a free stretch is said by its length and takes a session", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-13T12:40:00+03:00") }); // after the lecture and the noon prayer
  await seedFirestore(page, { "users/e2e-omar/exams/e1": { subject: "قواعد البيانات", course_code: "CS3302", exam_type: "final", date: "2026-10-15", time: "10:00", done: false } });
  await page.goto("/dashboard/");
  const day = page.getByRole("region", { name: "اليوم", exact: true });
  await expect(day.getByText(/^راح: محاضرة/)).toBeVisible();
  const review = "مراجعة للاختبار: قواعد البيانات";
  await expect(day.getByRole("region", { name: "باقي عليك" })).toContainText(review);
  await expect(page.getByRole("button", { name: "ابدأ المراجعة" })).toBeVisible();
  await day.locator("[data-fennec=gap]").getByRole("button").click();
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^حط ${review}`) }).click();
  // it has an hour now, and is kept with the exam
  await expect(day.getByRole("region", { name: "باقي عليك" })).toHaveCount(0);
  await expect(day).toContainText(review);
  await expect.poll(async () => (await readFirestore(page))["users/e2e-omar/exams/e1"].placed).toEqual({ "2026-10-13": expect.stringMatching(/^\d\d:\d\d$/) });
});

test("the university calendar and news open from the home page", async ({ page }) => {
  await page.goto("/dashboard/");
  await page.getByRole("button", { name: "التقويم والأخبار" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("tab", { name: "أخبار الجامعة" })).toBeVisible();
});

test("«معدّلي» shows the advisor's latest advice without re-running it", async ({ page }) => {
  await page.route("**/api/advisor/latest", (route) => route.fulfill({ json: { run: FIXTURE.run } }));
  await page.goto("/record/");
  const advice = page.getByRole("region", { name: "المرشد يقترح" });
  await expect(advice.getByText("الفصل الثاني 1448")).toBeVisible();
  await expect(advice.getByText("5 مقررات · 12 ساعة")).toBeVisible();
  await expect(advice.getByText("برمجة الحاسب بلغة جافا")).toBeVisible();
  await expect(advice.getByText(/رسبت في CS1701 مرتين/)).toBeVisible();
  await advice.getByRole("link", { name: /لماذا؟/ }).click();
  await expect(page).toHaveURL(/\/advisor\/?$/);
});

test("«معدّلي» invites a first analysis when there is none", async ({ page }) => {
  await page.goto("/record/");
  await expect(page.getByRole("link", { name: /وش أسجّل الفصل القادم؟/ })).toBeVisible();
});

test("in a holiday there are no lectures, and nobody is asked about an absence", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-22T10:05:00+03:00")); // Sunday in the autumn break, after the 8:00 lecture
  await page.goto("/dashboard/");
  await expect(page.getByText("إجازة الخريف", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/لين 28 نوفمبر/)).toBeVisible();
  await expect(page.getByRole("button", { name: "غبت" })).toHaveCount(0);
});

test("while the server sleeps, what this device has saved is shown and can be used", async ({ page }) => {
  await page.goto("/time/");
  await expect(page.getByRole("tablist", { name: "أيام الأسبوع" })).toBeVisible();
  await page.route("**/api/workspace", () => {}); // never answers
  await page.reload();
  await expect(page.getByRole("tablist", { name: "أيام الأسبوع" })).toBeVisible();
});

test("a low GPA: sessions for this term's courses are offered, and only what is taken goes into the week", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-18T09:00:00+03:00"));
  await page.route(/\/api\/workspace$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.transcript.gpa = 2;
    json.studyPlan = null;
    json.study_plan = null;
    return route.fulfill({ response, json });
  });
  await page.goto("/dashboard/");
  const offer = page.getByRole("region", { name: /معدلك 2\.00/ });
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "أضفها لأسبوعي" }).click();
  await expect(page.getByText("أضفتها لأسبوعك. تلقاها في «وقتي».")).toBeVisible();
  await expect(offer).toHaveCount(0);
  await expect(page.getByText(/^فاتتك/)).toHaveCount(0);
  await expect(page).toHaveTitle("اليوم · فطن");
});
