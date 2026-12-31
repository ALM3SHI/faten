import { describe, expect, it } from "vitest";
import { buildAgenda, nextUp } from "@/lib/agenda";
import { collectCourses } from "@/lib/courses";
import { addDays, normalizeExam, parseDay, type Exam } from "@/lib/exams";
import { courseShares, dayLoad } from "@/lib/plan-week";
import { parseReviewKey, reviewKey } from "@/lib/review-key";
import { buildStudyPlanView, freeStart, type StudyPlanInput } from "@/lib/study-plan";
import { pickLecture } from "@/lib/study-session";
import type { LectureSummary } from "@/lib/tutor";
import type { PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

const SUN = "2026-12-20"; // a Sunday
const exam = (id: string, date: string, extra: Partial<Exam> = {}): Exam => normalizeExam(id, { subject: "الشبكات", course_code: "CS4520", exam_type: "final", date, ...extra })!;
const task = (over: Partial<PlanTask> = {}): PlanTask => ({ title: "مراجعة", courseCode: "CS4520", durationMinutes: 60, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "", ...over });
const slot = (day: string, start_time: string, end_time: string): ScheduleSlot => ({ course_code: "CS4520", course_name: "الشبكات", day, start_time, end_time, type: "نظري" });
const view = (over: Partial<StudyPlanInput> = {}) =>
  buildStudyPlanView({ exams: [exam("net", "2026-12-24")], tasks: [], schedule: [], courses: [], today: SUN, dailyMinutes: 180, creditsOf: () => 3, energyPeak: "afternoon", restDay: 5, ...over });
const minutesOn = (v: ReturnType<typeof view>, date: string) => (v.reviews.get(date) ?? []).reduce((n, r) => n + r.minutes, 0);
const clash = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];

describe("reviews and the week are one plan", () => {
  it("reviews take only the time the week leaves", () => {
    const tasks = [task({ courseCode: "MATH1", durationMinutes: 60 }), task({ courseCode: "PHYS1", durationMinutes: 60, suggestedTime: "18:00" })];
    expect(minutesOn(view(), SUN)).toBeGreaterThan(60);
    expect(minutesOn(view({ tasks }), SUN)).toBeLessThanOrEqual(60);
  });

  it("a weekly session of the course counts for its exam, however its code is spelled", () => {
    const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء"];
    const v = view({ tasks: days.map((suggestedDay) => task({ courseCode: "cs 4520", suggestedDay })) });
    expect(v.weeklyFor(SUN).map((w) => w.examId)).toEqual(["net"]);
    const c = v.exams.coverage[0];
    const reviews = [0, 1, 2, 3].reduce((n, i) => n + minutesOn(v, addDays(SUN, i)), 0);
    expect(c.target).toBe(540);
    expect(c.planned).toBe(540);
    expect(reviews).toBe(540 - 4 * 60);
  });

  it("a full day before the exam still gets its final review", () => {
    const tasks = [task({ courseCode: "MATH1", durationMinutes: 240, suggestedDay: "الأربعاء", suggestedTime: "15:00" })];
    const last = view({ tasks }).reviews.get("2026-12-23")!;
    expect(last).toHaveLength(1);
    expect(last[0]).toMatchObject({ finalReview: true, minutes: 60 });
  });

  it("keeps the day of rest free until the exam is two days away", () => {
    const FRI = "2026-12-25";
    expect(minutesOn(view({ exams: [exam("a", "2026-12-30")] }), FRI)).toBe(0);
    expect(minutesOn(view({ exams: [exam("a", "2026-12-27")] }), FRI)).toBeGreaterThan(0);
  });

  it("nothing overlaps: not lectures, weekly sessions, appointments, or another review", () => {
    const schedule = [slot("الأحد", "15:00", "17:00"), slot("الأحد", "19:00", "20:00")];
    const tasks = [task({ courseCode: "MATH1", suggestedTime: "17:30" }), task({ courseCode: "X", targetDate: SUN, suggestedTime: "20:30", durationMinutes: 30 })];
    const v = view({ schedule, tasks, exams: [exam("net", "2026-12-23"), exam("db", "2026-12-24", { subject: "قواعد", course_code: "CS1" })] });
    const items = buildAgenda(parseDay(SUN), { schedule, tasks, completed: [], exams: [], reviews: v.reviews });
    expect(v.reviews.get(SUN)!.length).toBeGreaterThan(0);
    for (const [i, a] of items.entries()) for (const b of items.slice(i + 1)) expect(clash([a.start, a.end], [b.start, b.end]), `${a.start} ${b.start}`).toBe(false);
  });

  it("spreads a far exam evenly instead of filling the first days", () => {
    const v = view({ exams: [exam("a", "2027-01-03")] }); // two weeks, 540 minutes
    const load = Array.from({ length: 14 }, (_, i) => minutesOn(v, addDays(SUN, i)));
    expect(Math.max(...load)).toBeLessThanOrEqual(60);
    expect(v.exams.coverage[0].planned).toBeGreaterThanOrEqual(540);
    expect(v.exams.tight).toEqual([]);
  });

  it("a day of the rest of the term has no reviews once the exams are over", () => {
    expect([...view({ exams: [exam("net", "2026-12-24", { done: true })] }).reviews.keys()]).toEqual([]);
    expect(view({ exams: [] }).exams.days).toEqual([]);
  });
});

describe("what was done", () => {
  it("counts, stays on its day, and a missed day moves to the days left", () => {
    const fresh = view({ today: "2026-12-22" });
    const after = view({ today: "2026-12-22", exams: [exam("net", "2026-12-24", { studied: { "2026-12-20": 120 } })] });
    expect(after.exams.coverage[0].planned).toBe(fresh.exams.coverage[0].planned + 120);
    expect(after.reviews.get("2026-12-20")).toMatchObject([{ minutes: 120, done: true }]);
    expect(after.reviews.has("2026-12-21")).toBe(false); // missed: nothing left behind on it
  });

  it("ticking today's review keeps its time and the rest of the plan", () => {
    const before = view();
    const r = before.reviews.get(SUN)![0];
    const after = view({ exams: [exam("net", "2026-12-24", { studied: { [SUN]: r.minutes } })] });
    expect(after.reviews.get(SUN)).toEqual([{ ...r, done: true }]);
    expect(after.reviews.get("2026-12-21")).toEqual(before.reviews.get("2026-12-21"));
  });

  it("reads ticks made before they were saved with the exam", () => {
    expect(view({ oldTicks: { [`${SUN}|net`]: true } }).reviews.get(SUN)![0].done).toBe(true);
  });

  it("is kept when an exam is read back from the account, bad values dropped", () => {
    expect(exam("a", "2026-12-24", { studied: { "2026-12-20": 60, junk: 5, "2026-12-21": 0 } }).studied).toEqual({ "2026-12-20": 60 });
    expect("studied" in exam("a", "2026-12-24")).toBe(false);
  });
});

describe("the lists that show it", () => {
  const v = view();
  const input = { schedule: [], tasks: [], completed: [], exams: [], reviews: v.reviews };

  it("a review is a session in the day and in the week's load, at no hour until it is given one", () => {
    const load = dayLoad(buildAgenda(parseDay(SUN), input));
    expect(load.studyMin).toBe(minutesOn(v, SUN));
    const morning = new Date(2026, 11, 20, 8);
    expect(nextUp(morning, input)).toBeNull();
    const placed = view({ exams: [exam("net", "2026-12-24", { placed: { [SUN]: "17:15" } })] });
    expect(nextUp(morning, { ...input, reviews: placed.reviews })?.item).toMatchObject({ kind: "task", start: 17 * 60 + 15, key: v.reviews.get(SUN)![0].key });
    // over without it: open again, not «الحين» and not lost
    const late = view({ nowMin: 21 * 60, exams: [exam("net", "2026-12-24", { placed: { [SUN]: "17:15" } })] });
    expect(late.reviews.get(SUN)![0].placed).toBe(false);
  });

  it("and in the course's share of the week", () => {
    const rows = courseShares([{ code: "CS 4520", name: "الشبكات" }], [], [], v.reviews.get(SUN)!);
    expect(rows).toMatchObject([{ code: "CS 4520", sessions: 1, plannedMin: minutesOn(v, SUN), doneMin: 0 }]);
  });

  it("takes the course's name, and finds it when the exam has no code", () => {
    const courses = collectCourses([slot("الأحد", "08:00", "09:00")], [], []);
    const r = view({ courses, exams: [exam("net", "2026-12-24", { course_code: null })] }).reviews.get(SUN)![0];
    expect(r).toMatchObject({ code: "CS4520", name: "الشبكات" });
  });

  it("its key says which review it is", () => {
    expect(parseReviewKey(reviewKey(SUN, "ex_1", 45))).toEqual({ date: SUN, examId: "ex_1", minutes: 45 });
    expect(parseReviewKey("الأحد|16:00|CS4520")).toBeNull();
  });
});

it("the hour a review suits is still ahead today, and keeps clear of the prayers", () => {
  // 20 Dec in Makkah: asr 3:24, maghrib 5:43, isha 7:13
  const start = (v: ReturnType<typeof view>, date = SUN) => v.reviews.get(date)![0].start;
  const short = { dailyMinutes: 60 };
  expect(start(view({ ...short, nowMin: 8 * 60 }))).toBe(16 * 60);
  expect(start(view({ ...short, nowMin: 18 * 60 + 20 }))).toBe(19 * 60 + 45);
  expect(start(view({ ...short, nowMin: 18 * 60 }), "2026-12-21")).toBe(16 * 60);
  expect(start(view({ ...short, nowMin: 23 * 60 + 45 }))).toBe(16 * 60); // too late today: keeps its time
});

it("finds a free hour from the preferred time on, then earlier, then a shorter one", () => {
  expect(freeStart(60, [], 16 * 60)).toBe(16 * 60);
  expect(freeStart(60, [[16 * 60, 17 * 60]], 16 * 60)).toBe(17 * 60 + 15);
  expect(freeStart(60, [[15 * 60, 24 * 60]], 16 * 60)).toBe(7 * 60);
  expect(freeStart(180, [[7 * 60, 21 * 60]], 16 * 60)).toBe(21 * 60 + 15);
  expect(freeStart(60, [[7 * 60, 24 * 60]], 16 * 60)).toBeNull();
});

describe("the lecture a session opens", () => {
  const l = (id: string, over: Partial<LectureSummary>) => ({ id, courseCode: "CS4520", phase: "overview", reviewDue: 0, ...over }) as LectureSummary;
  it("review due, then begun, then the earliest not begun, then the last studied", () => {
    const newest = l("new", {});
    const oldest = l("old", {});
    const begun = l("begun", { phase: "topic" });
    const due = l("due", { phase: "done", reviewDue: 2 });
    const done = l("done", { phase: "done" });
    expect(pickLecture([newest, done, begun, due, oldest], "cs 4520")?.id).toBe("due");
    expect(pickLecture([newest, done, begun, oldest], "CS4520")?.id).toBe("begun");
    expect(pickLecture([newest, done, oldest], "CS4520")?.id).toBe("old");
    expect(pickLecture([done], "CS4520")?.id).toBe("done");
  });
  it("none for another course or a session without one", () => {
    expect(pickLecture([l("a", { courseCode: null }), l("b", { courseCode: "MATH1" })], "CS4520")).toBeNull();
    expect(pickLecture([l("a", { courseCode: null })], "")).toBeNull();
  });
});
