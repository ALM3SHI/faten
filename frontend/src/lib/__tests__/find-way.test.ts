import { describe, expect, it } from "vitest";
import { wayFor } from "@/lib/find-way";

describe("find way", () => {
  it("takes them to the button for something they want to do", () => {
    expect(wayFor("وين أسجّل غيابي؟")).toEqual({ path: "/attendance", at: "absence-add" });
    expect(wayFor("ابي أضيف اختبار")).toEqual({ path: "/exams", at: "add-exam" });
    expect(wayFor("كيف أرفع سجلي")?.path).toBe("/transcript");
    expect(wayFor("القاعة")?.at).toBe("map-search");
    expect(wayFor("كيف أرتب أسبوعي", true)).toEqual({ path: "/time", at: "rebuild" });
    expect(wayFor("كيف أرتب أسبوعي", false)?.at).toBe("build-week");
  });
  it("leaves a question to the chat", () => {
    for (const q of ["كم باقي لي غياب؟", "متى الاختبارات النهائية؟", "ليش معدلي نزل؟", "اشرح لي لائحة الغياب", "الدكتور قال الاختبار الجاي صعب وأنا خايف", ""]) expect(wayFor(q)).toBeNull();
  });
});
