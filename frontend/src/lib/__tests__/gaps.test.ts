import { describe, expect, it } from "vitest";
import { buildAgenda, type AgendaInput } from "@/lib/agenda";
import { lengthInWords, missedSessions } from "@/lib/due";
import { fitsAt, gapsIn, laterTimes, placesFor } from "@/lib/gaps";
import type { PlanTask } from "@/store/planStore";
import type { ScheduleSlot } from "@/store/scheduleStore";

// The week of Sunday 15 Nov 2026 in Makkah: noon 12:05, asr 3:16, maghrib 5:39, isha 7:09
const day = (d: number, h = 0, m = 0) => new Date(2026, 10, d, h, m);
const slot = (d: string, start_time: string, end_time: string): ScheduleSlot => ({ course_code: "A", course_name: "A", day: d, start_time, end_time, type: "نظري" });
const task = (over: Partial<PlanTask> = {}): PlanTask => ({ title: "مراجعة", courseCode: "A", durationMinutes: 50, suggestedDay: "الأحد", suggestedTime: "16:00", priority: "medium", reason: "", ...over });
const input: AgendaInput = { schedule: [slot("الأحد", "08:00", "09:40"), slot("الأحد", "10:00", "11:40"), slot("الثلاثاء", "10:00", "14:40")], tasks: [task(), task({ courseCode: "B", suggestedDay: "الإثنين", suggestedTime: "17:00", durationMinutes: 90 })], completed: [], exams: [] };
const sunday = buildAgenda(day(15), input);

describe("the free time of a day", () => {
  it("is what is left between things, with time kept for the prayers in it", () => {
    const [noon, evening, ...none] = gapsIn(sunday, day(15), 8 * 60);
    expect(none).toEqual([]);
    expect(noon).toMatchObject({ start: 700, end: 960, prayers: ["الظهر", "العصر"], next: { kind: "task" } });
    expect(noon.stretches).toEqual([[750, 916]]); // 11:40 to noon is too short, 3:41 to 4:00 too
    expect(evening).toMatchObject({ start: 1010, end: 1410, next: null });
  });
  it("starts from now, and a session already done gives its time back", () => {
    expect(gapsIn(sunday, day(15), 730)[0].start).toBe(730);
    const done = buildAgenda(day(15), { ...input, completed: ["الأحد|16:00|A|@2026-11-15"] });
    expect(gapsIn(done, day(15), 730)).toMatchObject([{ start: 730, end: 1410 }]);
  });
  it("the Friday prayer takes an hour", () => {
    const [free] = gapsIn([], day(20), 11 * 60);
    expect(free.prayers[0]).toBe("الجمعة");
    expect(free.stretches[0][1] - 660).toBeLessThan(70);
    expect(free.stretches[1][0] - free.stretches[0][1]).toBe(60);
  });
  it("a session fits only where it is whole", () => {
    const [noon] = gapsIn(sunday, day(15), 8 * 60);
    expect(fitsAt(noon, 90)).toBe(750);
    expect(fitsAt(noon, 180)).toBeNull();
  });
});

describe("a session that was missed", () => {
  const now = day(17, 15, 0); // Tuesday afternoon
  const missed = missedSessions(now, input);
  it("is known by the hour it had, the latest first", () => {
    expect(missed.map((d) => [d.date, d.was, d.task.courseCode])).toEqual([["2026-11-16", 1020, "B"], ["2026-11-15", 960, "A"]]);
    expect(missedSessions(day(15, 16, 30), input)).toEqual([]);
    expect(missedSessions(day(15, 17, 0), input)).toHaveLength(1);
  });
  it("gets a free place in what is left of the week, never on another", () => {
    const [b, a] = placesFor(missed, now, input, 5);
    expect(b).toMatchObject({ start: 945 });
    expect(b!.date.getDate()).toBe(17);
    expect(a!.date.getDate() > 17 || a!.start >= b!.start + 90).toBe(true);
    // four of them are not all put in one evening while other days have room
    const four = placesFor([...missed, ...missed.map((d) => ({ ...d, key: d.key + "2" }))], now, input, 5);
    expect(four.filter((p) => p!.date.getDate() === 17)).toHaveLength(2);
    // Friday is the day of rest: on it, only Saturday is left
    expect(placesFor(missed, day(20, 9), input, 5)[0]!.date.getDate()).toBe(21);
    expect(placesFor(missed, day(21, 22, 45), input, 5)).toEqual([null, null]);
  });
  it("can be put off to three times that are really free", () => {
    const times = laterTimes(missed[0], now, input, 5);
    expect(times).toHaveLength(3);
    for (const t of times) {
      expect(t.date.getDay()).not.toBe(5);
      const free = gapsIn(buildAgenda(t.date, input), t.date);
      expect(free.some((g) => g.stretches.some(([s, e]) => t.start >= s && t.start + 90 <= e)), `${t.date.getDate()} ${t.start}`).toBe(true);
    }
  });
  it("a review only moves inside its own day", () => {
    const review = { ...missed[0], date: "2026-11-17", task: { ...missed[0].task, review: { examId: "e", date: "2026-11-17" } } };
    const times = laterTimes(review, now, input, 5);
    expect(times.length).toBeGreaterThan(0);
    for (const t of times) expect(t.date.getDate()).toBe(17);
  });
});

it("says a length the way people do", () => {
  expect([1, 2, 5, 40, 60, 75, 90, 120, 150, 230, 260, 720].map(lengthInWords)).toEqual(["دقيقة", "دقيقتين", "5 دقايق", "40 دقيقة", "ساعة", "ساعة وربع", "ساعة ونص", "ساعتين", "ساعتين ونص", "3 ساعات و50 دقيقة", "4 ساعات و20 دقيقة", "12 ساعة"]);
});
