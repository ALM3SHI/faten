import { describe, expect, it } from "vitest";
import { lectureWhen, lecturesLeftToday, momentOf, nextLecture, sessionForExam, termWeek, absenceNote, dayLine } from "@/lib/today";
import { buildAgenda, type AgendaInput, type AgendaItem } from "@/lib/agenda";
import type { Review } from "@/lib/study-plan";
import type { PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

const slot = (day: string, start: string, end: string, code = "CS3301"): ScheduleSlot =>
  ({ course_code: code, course_name: code, day, start_time: start, end_time: end, type: "نظري" }) as ScheduleSlot;

// Tuesday 13 Oct 2026, 09:30
const TUE = new Date(2026, 9, 13, 9, 30);
const schedule = [slot("الأحد", "08:00", "09:40", "A"), slot("الثلاثاء", "10:00", "11:40", "B"), slot("الثلاثاء", "08:00", "09:50", "C")];

describe("nextLecture", () => {
  it("returns the lecture in progress first", () => {
    const n = nextLecture(schedule, TUE)!;
    expect(n.slot.course_code).toBe("C");
    expect(lectureWhen(n, TUE)).toBe("الآن");
    expect(lecturesLeftToday(schedule, TUE)).toBe(2);
  });

  it("counts down within the hour, then shows the time", () => {
    const at = new Date(2026, 9, 13, 9, 55);
    const n = nextLecture(schedule, at)!;
    expect(n.slot.course_code).toBe("B");
    expect(lectureWhen(n, at)).toBe("بعد 5 د");
    expect(lectureWhen(n, new Date(2026, 9, 13, 8, 30))).toBe("بعد ساعة ونص");
  });

  it("looks ahead to the next teaching day", () => {
    const evening = new Date(2026, 9, 13, 20, 0);
    const n = nextLecture(schedule, evening)!;
    expect(n.slot.course_code).toBe("A");
    expect(n.dayOffset).toBe(5);
    expect(lectureWhen(n, evening)).toBe("الأحد 8:00 ص");
    const sat = new Date(2026, 9, 17, 12, 0);
    expect(lectureWhen(nextLecture(schedule, sat)!, sat)).toBe("بكرة 8:00 ص");
  });

  it("handles an empty or broken timetable", () => {
    expect(nextLecture([], TUE)).toBeNull();
    expect(nextLecture([{ day: "الثلاثاء" } as ScheduleSlot], TUE)).toBeNull();
  });
});

describe("termWeek", () => {
  it("numbers the teaching weeks from the first day of term", () => {
    expect(termWeek(new Date(2026, 7, 23))).toMatchObject({ week: 1 });
    expect(termWeek(TUE)).toMatchObject({ week: 8 });
  });
});

describe("the day in a sentence", () => {
  const lecture = (start: number, end: number) => ({ kind: "lecture", start, end, slot: {} }) as unknown as AgendaItem;
  const session = (start: number, end: number, done = false) => ({ kind: "task", start, end, done, key: "k", task: { durationMinutes: 50 } }) as unknown as AgendaItem;
  const day = [lecture(480, 580), lecture(600, 700), session(720, 810), session(960, 1010)];
  it("says what is in it, what is left, and when it ends", () => {
    expect(dayLine(day, 450)).toBe("عندك اليوم محاضرتين وجلستين مذاكرة، وتخلص 4:50 م.");
    expect(dayLine(day, 710)).toBe("باقي لك جلستين مذاكرة، وتخلص 4:50 م.");
    expect(dayLine([lecture(480, 580), session(960, 1010)], 480)).toBe("باقي لك محاضرة وجلسة مذاكرة، وتخلص 4:50 م.");
  });
  it("does not say the day is done while a session was missed", () => {
    expect(dayLine(day, 1200)).toBe("خلص يومك، وباقي جلستين ما سويتهم.");
    expect(dayLine([lecture(480, 580), session(720, 770, true)], 1200)).toBe("خلصت يومك كامل. ارتاح.");
    expect(dayLine([], 600, true)).toContain("يوم راحتك");
    expect(dayLine([], 600)).toContain("فاضي");
  });
  it("keeps what has no hour apart from when the day ends", () => {
    const review = { ...(session(1020, 1110) as object), open: true } as AgendaItem;
    expect(dayLine([...day, review], 710)).toBe("باقي لك جلستين مذاكرة، وتخلص 4:50 م. وعليك مراجعة ساعة ونص.");
    expect(dayLine([lecture(480, 580), review], 700)).toBe("خلصت مواعيدك اليوم، وباقي عليك مراجعة ساعة ونص.");
    expect(dayLine([review], 700)).toBe("ما عندك محاضرات ولا جلسات اليوم، وعليك مراجعة ساعة ونص.");
  });
});

describe("what this moment is", () => {
  // Sunday 15 Nov 2026 in Makkah: noon 12:05, asr 3:16, maghrib 5:39, isha 7:09
  const at = (h: number, m = 0, day = 15) => new Date(2026, 10, day, h, m);
  const task = (over: Partial<PlanTask> = {}): PlanTask => ({ title: "مراجعة", courseCode: "A", durationMinutes: 50, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "", ...over });
  const review = { key: "review|2026-11-15|e|90", start: 720, minutes: 90, done: false, placed: false, task: task({ title: "مراجعة للاختبار", durationMinutes: 90, review: { examId: "e", date: "2026-11-15" } }) } as Review;
  const input: AgendaInput = { schedule: [slot("الأحد", "08:00", "09:40", "A"), slot("الأحد", "10:00", "11:40", "B"), slot("الإثنين", "09:00", "10:40", "C")], tasks: [task()], completed: [], exams: [], reviews: new Map([["2026-11-15", [review]]]) };

  it("before the first lecture it is that lecture, in it what is left of it", () => {
    expect(momentOf(at(7, 30), input)).toMatchObject({ kind: "next", inMin: 30 });
    expect(momentOf(at(9, 20), input)).toMatchObject({ kind: "now", item: { kind: "lecture", end: 580 } });
    expect(momentOf(at(9, 45), input)).toMatchObject({ kind: "next", inMin: 15 }); // twenty minutes are not free time
  });
  it("a free stretch has its end and what fits in it, never called «الحين»", () => {
    const m = momentOf(at(12, 10), input);
    expect(m).toMatchObject({ kind: "gap", prayer: "الظهر", gap: { start: 730, end: 960, prayers: ["العصر"] } });
    expect(m.kind === "gap" && m.fits.map((d) => d.key)).toEqual([review.key]);
  });
  it("after the last hour: what is still to do, then tomorrow", () => {
    const m = momentOf(at(21, 30), input);
    expect(m.kind === "left" && m.due.map((d) => d.was)).toEqual([null, 960]);
    expect(momentOf(at(23, 0), input)).toMatchObject({ kind: "over", empty: false, next: { dayOffset: 1 } });
  });
  it("a day of rest does not bring up what was missed on other days", () => {
    expect(momentOf(at(11, 0, 20), { ...input, reviews: undefined }, 5)).toMatchObject({ kind: "over", empty: true });
    expect(momentOf(at(11, 0, 19), { ...input, reviews: undefined }, 5)).toMatchObject({ kind: "left" });
  });
  it("finds an exam's own session", () => {
    const items = buildAgenda(at(8), input);
    expect(sessionForExam(items, "e", "", "2026-11-15")?.key).toBe(review.key);
    expect(sessionForExam(items, "other", "A", "2026-11-15")?.task.title).toBe("مراجعة");
    expect(sessionForExam(items, "other", "", "2026-11-15")).toBeNull();
  });
});

describe("what one more absence costs", () => {
  it("is said only when it is close", () => {
    expect(absenceNote({ level: "safe", remaining: 4, total: 30 })).toBeNull();
    expect(absenceNote({ level: "warning", remaining: 1, total: 30 })).toBe("باقي لك غياب واحد بس");
    expect(absenceNote({ level: "danger", remaining: 0, total: 30 })).toContain("لا تغيب");
    expect(absenceNote({ level: "deprived", remaining: 0, total: 30 })).toContain("تعدّيت");
    expect(absenceNote({ level: "safe", remaining: 0, total: 0 })).toBeNull();
  });
});
