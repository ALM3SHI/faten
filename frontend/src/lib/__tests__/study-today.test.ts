import { describe, expect, it } from "vitest";
import { studyToday } from "@/lib/study-today";
import type { Exam } from "@/lib/exams";
import type { LectureSummary } from "@/lib/tutor";

const NOW = new Date("2026-11-15T09:00:00+03:00");
const lecture = (o: Partial<LectureSummary>): LectureSummary => ({
  id: "l1", title: "المفاتيح", fileName: "a.pdf", fileHash: "h", pageCount: 20, courseCode: "CS3302", topics: 4, estMinutes: 40, phase: "topic",
  counts: { mastered: 1 } as LectureSummary["counts"], reviewDue: 0, finalScore: null, updatedAt: "2026-11-10T00:00:00Z", ...o,
});
const exam = { id: "e", subject: "قواعد البيانات", course_code: "CS3302", exam_type: "midterm", date: "2026-11-19", done: false } as unknown as Exam;

describe("study today", () => {
  it("has nothing to say with nothing to go on", () => {
    expect(studyToday([], [], [], NOW)).toEqual([]);
  });
  it("puts the review that is due before the exam's lecture, and says why each was picked", () => {
    const picks = studyToday([lecture({}), lecture({ id: "l2", title: "التطبيع", courseCode: "CS1", phase: "done", reviewDue: 2, finalScore: 0.9, counts: { mastered: 2, review_due: 2 } as LectureSummary["counts"] })], [], [exam], NOW);
    expect(picks.map((p) => p.id)).toEqual(["review:l2", "lecture:l1"]);
    expect(picks[1].why).toContain("قواعد البيانات");
    // a quarter is mastered, so three quarters of the time is left
    expect(picks[1].minutes).toBe(30);
    expect(picks[1].action).toBe("كمّل من وين وقفت");
  });
  it("asks for the file when the exam's course has none", () => {
    const [first] = studyToday([], [], [exam], NOW);
    expect(first.upload).toBe(true);
    expect(first.why).toContain("ما عندي منها");
  });
  it("leaves a finished lecture alone", () => {
    expect(studyToday([lecture({ phase: "done", finalScore: 1, counts: { mastered: 4 } as LectureSummary["counts"] })], [], [], NOW)).toEqual([]);
  });
});
