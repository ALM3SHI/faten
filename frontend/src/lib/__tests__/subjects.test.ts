import { describe, expect, it } from "vitest";
import { subjectOf } from "@/lib/subjects";

describe("subjectOf", () => {
  it.each([
    ["الذكاء الاصطناعي", "CS3301", "ai"],
    ["قواعد البيانات", "CS3302", "databases"],
    ["شبكات الحاسب", "CS3303", "networks"],
    ["أمن المعلومات", "CS3304", "security"],
    ["أمن الشبكات", "", "security"],
    ["هياكل البيانات", "CS2201", "algorithms"],
    ["مقدمة في البرمجة", "CS1101", "programming"],
    ["تفاعل الإنسان والحاسب", "CS3305", "programming"],
    ["تفاضل وتكامل (1)", "MATH1101", "math"],
    ["الاحتمالات والإحصاء", "STAT2101", "math"],
    ["فيزياء عامة", "PHYS1101", "science"],
    ["اللغة الإنجليزية", "ENG1101", "humanities"],
    ["الثقافة الإسلامية", "", "humanities"],
    ["", "MATH 2101", "math"],
  ])("%s %s → %s", (name, code, subject) => {
    expect(subjectOf(name, code)).toBe(subject);
  });
});
