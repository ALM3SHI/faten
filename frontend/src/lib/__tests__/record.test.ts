import { beforeEach, describe, expect, it } from "vitest";
import { profileWithRecord, saveRecord } from "@/lib/record";
import type { ParsedTranscript } from "@/lib/transcript-parser";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";

const facts = { name: "عمر", nameEn: "Omar", studentId: "441000000", major: "علوم الحاسب", gpa: 3.56 };
const blank = { basic: { name: "", major: "", studentId: "", totalPlanHours: "" as const }, goals: { currentGpa: 0, targetGpa: 3.75 } };

describe("profileWithRecord", () => {
  it("fills what the profile is missing from the record", () => {
    const p = profileWithRecord(blank, facts);
    expect(p.basic).toMatchObject({ name: "عمر", major: "علوم الحاسب", studentId: "441000000" });
    expect(p.goals).toEqual({ currentGpa: 3.56, targetGpa: 3.75 });
  });

  it("keeps what the student typed, but the GPA is the record's", () => {
    const p = profileWithRecord(
      { basic: { ...blank.basic, name: "عمر الحسن" }, goals: { currentGpa: 2.5, targetGpa: 3.75 } },
      facts,
    );
    expect(p.basic.name).toBe("عمر الحسن");
    expect(p.goals.currentGpa).toBe(3.56);
  });

  it("changes nothing without a record", () => {
    const p = profileWithRecord(blank, { name: null, nameEn: null, studentId: null, major: null, gpa: null });
    expect(p.basic.name).toBe("");
    expect(p.goals.currentGpa).toBe(0);
  });
});

describe("saveRecord", () => {
  beforeEach(() => {
    useTranscriptStore.getState().clearTranscript();
    useProfileStore.setState({ basic: { ...blank.basic }, goals: { ...blank.goals } });
  });

  it("updates the record and the profile together", () => {
    saveRecord({ ...facts, planHours: null, completedCourses: [{ code: "CS1101" }], registeredCourses: [] } as unknown as ParsedTranscript);
    expect(useTranscriptStore.getState().completedCourses).toHaveLength(1);
    expect(useProfileStore.getState().basic).toMatchObject({ name: "عمر", studentId: "441000000", totalPlanHours: "" });
    expect(useProfileStore.getState().goals).toMatchObject({ currentGpa: 3.56, targetGpa: 3.75 });
  });
});

it("an English-only record keeps the Arabic name the student goes by", () => {
  useProfileStore.getState().setBasic({ name: "عمر" });
  saveRecord({ name: null, nameEn: "OMAR ALI", completedCourses: [], registeredCourses: [] } as unknown as ParsedTranscript);
  expect(useProfileStore.getState().basic.name).toBe("عمر");
  useProfileStore.getState().setBasic({ name: "" });
  saveRecord({ name: null, nameEn: "OMAR ALI", completedCourses: [], registeredCourses: [] } as unknown as ParsedTranscript);
  expect(useProfileStore.getState().basic.name).toBe("OMAR ALI");
});
