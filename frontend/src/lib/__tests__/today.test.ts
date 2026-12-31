import { describe, expect, it } from "vitest";
import { lectureWhen, lecturesLeftToday, nextLecture, termWeek, absenceNote, dayLine } from "@/lib/today";
import type { AgendaItem } from "@/lib/agenda";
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
    expect(lectureWhen(n, new Date(2026, 9, 13, 8, 30))).toBe("بعد ساعة");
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
