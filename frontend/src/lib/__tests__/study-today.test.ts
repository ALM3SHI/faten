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
  const due = (id: string, n: number, over: Partial<LectureSummary> = {}) => lecture({ id, title: `محاضرة ${id}`, courseCode: `X${id}`, phase: "done", reviewDue: n, finalScore: 0.9, counts: { review_due: 4 } as LectureSummary["counts"], ...over });
  const soon = { ...exam, date: "2026-11-16" } as Exam;

  it("never lets reviews push an exam off the page", () => {
    const fresh = lecture({ phase: "overview", counts: {} as LectureSummary["counts"] });
    const picks = studyToday([due("a", 1), due("b", 1), due("c", 7), fresh], [], [soon], NOW);
    expect(picks.map((p) => p.id)).toEqual(["lecture:l1", "reviews"]);
    expect(picks[0].why).toBe("اختبار قواعد البيانات بكرة");
  });
  it("puts what is due of the exam's own lecture first, and the rest after it", () => {
    const picks = studyToday([due("a", 1), due("l1", 2, { courseCode: "CS3302" })], [], [soon], NOW);
    expect(picks.map((p) => p.id)).toEqual(["review:l1", "review:a"]);
    expect(picks[0].why).toContain("اختبار قواعد البيانات");
  });
  it("is one sitting of ten minutes, whole lectures at a time", () => {
    const [one] = studyToday([due("a", 2), due("b", 2), due("c", 3)], [], [], NOW);
    expect(one).toMatchObject({ id: "reviews", minutes: 8, action: "راجع (4)" });
    expect(one.then).toHaveLength(1);
    const [many] = studyToday([due("a", 7)], [], [], NOW);
    expect(many).toMatchObject({ minutes: 10, action: "راجع (5)" });
  });
  it("does not forget a finished lecture that left topics weak", () => {
    const [p] = studyToday([lecture({ phase: "done", finalScore: 0.45, counts: { needs_review: 4 } as LectureSummary["counts"] })], [], [], NOW);
    expect(p).toMatchObject({ id: "weak:l1", mastered: 0 });
    expect(p.why).toContain("4 مواضيع");
  });
  it("leaves a finished lecture alone", () => {
    expect(studyToday([lecture({ phase: "done", finalScore: 1, counts: { mastered: 4 } as LectureSummary["counts"] })], [], [], NOW)).toEqual([]);
  });
});
