import { describe, expect, it } from "vitest";
import { delayLabel, oneReason, parseCodes, tagLabel, termOptions } from "@/lib/advisor";
import { isProtectedPath } from "@/lib/routes";
import { sectionFor } from "@/lib/nav";
import { shortName } from "@/components/advisor/instructor-profiles";

describe("advisor helpers", () => {
  it("parses typed course codes in any common format", () => {
    expect(parseCodes("cs1701, CS 2105؛ mth-1602\nCS1701 ELIE1201")).toEqual(["CS1701", "CS2105", "MTH1602", "ELIE1201"]);
    expect(parseCodes("مقرر بلا رمز")).toEqual([]);
  });

  it("lists terms with or without summers", () => {
    expect(termOptions(1448, 4, false).map((t) => t.value)).toEqual(["1448-1", "1448-2", "1449-1", "1449-2"]);
    expect(termOptions(1448, 3, true).map((t) => t.label)).toEqual(["الفصل الأول 1448", "الفصل الثاني 1448", "الفصل الصيفي 1448"]);
  });

  it("labels planner tags and delay costs", () => {
    expect(tagLabel("unlocks:3")).toBe("يفتح 3");
    expect(tagLabel("repeat")).toBe("إعادة");
    expect(delayLabel(null)).toBeNull();
    expect(delayLabel(0)).toBe("يمكن تأجيله دون تأخير التخرج");
    expect(delayLabel(1)).toBe("تأجيله يؤخر التخرج فصلاً");
  });

  it("is a protected page in the معدّلي space", () => {
    expect(isProtectedPath("/advisor/")).toBe(true);
    expect(sectionFor("/advisor")?.id).toBe("record");
  });

  it("shortens instructor names to first and last name", () => {
    expect(shortName("محمد علي عيد الغامدي")).toBe("محمد الغامدي");
    expect(shortName(" حاتم السواط ")).toBe("حاتم السواط");
  });
});

describe("one reason for a course", () => {
  const c = { tags: [] as string[], unlocks: [] as string[], delay_cost_terms: 0 as number | null, reasons: ["سبب من الخادم"] };
  it("says what weighs most", () => {
    expect(oneReason({ ...c, tags: ["repeat", "critical", "unlocks:9"] })).toBe("تعيده أول، وراه 9 مقررات ما تنفتح إلا بعده");
    expect(oneReason({ ...c, delay_cost_terms: 1, tags: ["unlocks:3"] })).toBe("تأجيله يأخّر تخرجك فصل");
    expect(oneReason({ ...c, tags: ["unlocks:1"] })).toBe("وراه مقرر ما ينفتح إلا بعده. مرنة");
    expect(oneReason(c)).toBe("مرنة");
    expect(oneReason({ ...c, delay_cost_terms: null })).toBe("سبب من الخادم");
  });
});
