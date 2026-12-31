import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("profile tabs keep their place in the URL and one save bar covers the edits", async ({ page }) => {
  await signIn(page);
  await page.goto("/profile/");
  const tabs = page.getByRole("tablist", { name: "أقسام الملف الشخصي" });
  await expect(tabs.getByRole("tab")).toHaveText(["بياناتي", "الإعدادات", "الخصوصية"]);
  await expect(page.getByRole("heading", { name: "البيانات الأساسية" })).toBeVisible();
  await expect(page.getByText("عندك تغييرات غير محفوظة")).toHaveCount(0);

  await page.getByLabel("الاسم الكامل").fill("عمر المعاشي");
  await expect(page.getByText("عندك تغييرات غير محفوظة")).toBeVisible();
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(page.getByText("حفظنا ملفك")).toBeVisible();
  await expect(page.getByText("عندك تغييرات غير محفوظة")).toHaveCount(0);

  await tabs.getByRole("tab", { name: "الخصوصية" }).click();
  await expect(page).toHaveURL(/#account$/);

  await page.goto("/profile/#notifications");
  // the link goes to the card itself, not to the top of the settings
  await expect(page.getByRole("heading", { name: "الإشعارات على الجوال" })).toBeInViewport();
  await expect(tabs.getByRole("tab", { name: "الإعدادات" })).toHaveAttribute("aria-selected", "true");

  // each paper has one place that takes it
  await page.goto("/profile/");
  await expect(page.getByRole("link", { name: /الجدول الدراسي/ })).toHaveAttribute("href", /\/schedule/);
  await expect(page.getByRole("link", { name: /السجل الأكاديمي/ })).toHaveAttribute("href", /\/transcript/);
});
