import { describe, expect, it } from "vitest";
import { FRAME, afterTerm, drawReach, gradedAttempts, nearerGoals, standingOf, termsOf, verdictOn, type ReachCourse, type Standing, seenChange } from "@/lib/reach";

const at = (gpa: number, over: Partial<Standing> = {}): Standing => {
  const graded = over.graded ?? 41;
  return { gpa, graded, points: gpa * graded, done: 41, plan: 132, left: 91, term: 15, ...over };
};
const course = (code: string, creditHours: number, grade: string, semester: string): ReachCourse => ({ code, creditHours, grade, semester });
const [T1, T2, T3] = ["الفصل الأول 1446", "الفصل الثاني 1446", "الفصل الأول 1447"];

describe("standingOf", () => {
  const failedOnce = [course("CS1", 3, "F", T1), course("CS2", 3, "A", T1), course("CS1", 3, "B", T2)];

  it("averages over every graded attempt, and moves along the road by what was passed", () => {
    const s = standingOf({ gpa: 2.25, courses: failedOnce, earnedHours: 6, planHours: 132, termHours: 15 });
    expect(s).toMatchObject({ graded: 9, points: 20.25, done: 6, left: 126 });
  });
  it("counts the passed hours itself when the record does not state them", () => {
    expect(standingOf({ gpa: null, courses: failedOnce, earnedHours: null, planHours: null, termHours: 0 })).toMatchObject({ gpa: 2.25, done: 6, left: null });
  });
  it("leaves out what has no points, and a row read twice", () => {
    expect(gradedAttempts([course("CS1", 3, "W", T1), course("CS2", 3, "NP", T1), course("CS3", 3, "A", T1), course("CS3", 3, "A", T1)])).toHaveLength(1);
  });
  it("takes a GPA typed by hand over the hours passed", () => {
    expect(standingOf({ gpa: 3.2, courses: [], earnedHours: 40, planHours: 132, termHours: 0 })).toMatchObject({ graded: 40, points: 128 });
  });
  it("keeps the shown GPA when the courses tell another", () => {
    expect(standingOf({ gpa: 3, courses: failedOnce, earnedHours: 6, planHours: 132, termHours: 0 }).points).toBe(27);
  });
});

describe("termsOf", () => {
  const courses = [course("CS3", 3, "A+", T3), course("CS1", 3, "F", T1), course("CS2", 3, "A", T1), course("CS1", 3, "B", T2)];
  const s = standingOf({ gpa: 2.69, courses, earnedHours: 12, planHours: 132, termHours: 0 });

  it("puts the terms in order, with what each did to the GPA", () => {
    const terms = termsOf(courses, s);
    expect(terms.map((t) => t.label)).toEqual(["الفصل الأول 1446", "الفصل الثاني 1446", "الفصل الأول 1447"]);
    expect(terms[0].change).toBeNull();
    expect(terms[1].change).toBeCloseTo(0.375);
  });
  it("starts after hours credited from before, and ends where he stands", () => {
    const terms = termsOf(courses, s); // 9 hours in terms, 12 stated
    expect(terms.map((t) => t.done)).toEqual([6, 9, 12]);
  });
  it("never goes back along the road, whatever the term was like", () => {
    const bad = [course("A1", 3, "A", T1), course("A2", 3, "F", T2), course("A3", 3, "F", T3)];
    const terms = termsOf(bad, standingOf({ gpa: null, courses: bad, earnedHours: 3, planHours: 132, termHours: 0 }));
    expect(terms.map((t) => t.done)).toEqual([3, 3, 3]);
    expect(terms[2].cumulative).toBeLessThan(terms[0].cumulative);
  });
});

describe("verdictOn", () => {
  it("3.62 to 3.75: reachable over the plan, though no single term does it", () => {
    expect(verdictOn(at(3.62), 3.75)).toEqual({ kind: "reach", need: 3.81, hard: true, best: 3.88, alone: null, termBest: 3.72 });
  });
  it("says when this one term is enough", () => {
    expect(verdictOn(at(3.74), 3.75)).toMatchObject({ kind: "reach", alone: 3.78 });
  });
  it("2.00 to 3.75: out of reach, with two goals that are not", () => {
    const v = verdictOn(at(2), 3.75);
    expect(v).toEqual({ kind: "far", best: 3.37, goals: [{ target: 3, need: 3.46 }, { target: 2.5, need: 2.73 }] });
  });
  it("past it: the average that keeps it", () => {
    expect(verdictOn(at(3.9), 3.75)).toMatchObject({ kind: "there", keep: 3.69, safe: false });
    expect(verdictOn(at(3.75, { points: 3.748 * 41 }), 3.75)).toMatchObject({ kind: "there", keep: 3.75 });
    expect(verdictOn(at(3.9, { graded: 125, done: 125, left: 7 }), 3)).toMatchObject({ kind: "there", keep: null, safe: true });
  });
  it("the states with something missing", () => {
    expect(verdictOn(at(0, { graded: 0, points: 0, done: 0, left: 132 }), 3.75).kind).toBe("fresh");
    expect(verdictOn(at(3.62), 0)).toEqual({ kind: "noTarget", best: 3.88 });
    expect(verdictOn(at(3.62, { plan: null, left: null }), 3.75).kind).toBe("noPlan");
    expect(verdictOn(at(3.8, { plan: null, left: null }), 3.75)).toMatchObject({ kind: "there", keep: 3.75 });
    expect(verdictOn(at(3.62, { done: 132, left: 0 }), 3.75)).toMatchObject({ kind: "done" });
  });
});

describe("nearerGoals", () => {
  it("near the end the steps get finer, and always above today's GPA", () => {
    const s = at(3.62, { graded: 122, done: 122, left: 10 });
    const goals = nearerGoals(s);
    expect(goals.length).toBeGreaterThan(0);
    for (const g of goals) {
      expect(g.target).toBeGreaterThan(3.62);
      expect(g.need).toBeLessThanOrEqual(4);
      expect(verdictOn(s, g.target).kind).toBe("reach");
    }
  });
  it.each([1.2, 1.5, 2, 2.4, 2.9, 3.3, 3.6, 3.8, 3.95])("goals from %f can all be reached", (gpa) => {
    for (const left of [6, 30, 91]) for (const g of nearerGoals(at(gpa, { left }))) expect(verdictOn(at(gpa, { left }), g.target).kind).toBe("reach");
  });
});

describe("afterTerm", () => {
  const rows = [{ code: "A", credits: 3, points: null }, { code: "B", credits: 3, points: null }];

  it("changes nothing until a grade is picked", () => {
    expect(afterTerm(at(3.62), rows)).toMatchObject({ gpa: 3.62, done: 47, left: 85 });
  });
  it("a fail weighs on the GPA and leaves the road where it was", () => {
    const s = afterTerm(at(3), [{ code: "A", credits: 3, points: 0 }]);
    expect(s).toMatchObject({ graded: 44, done: 41, left: 91 });
    expect(s.gpa).toBeCloseTo(123 / 44);
  });
  it("repeating a passed course adds no hours to the plan", () => {
    expect(afterTerm(at(3), [{ code: "A", credits: 3, points: 4 }], new Set(["A"])).done).toBe(41);
  });
});

describe("drawReach", () => {
  const terms = [[11, 3.75, 3.75], [23, 3.42, 3.58], [32, 3.67, 3.6], [41, 3.75, 3.62]].map(([done, gpa, cumulative], i) => ({ semester: `${i}`, label: `${i}`, gpa, cumulative, change: null, hours: 10, done }));
  const box = { width: 358, height: 260 };

  it("reads from the right: later is further left, higher is higher", () => {
    const d = drawReach({ standing: at(3.62), terms, target: 3.75, ...box });
    expect(d.x(0)).toBe(358 - FRAME.right);
    expect(d.x(132)).toBe(FRAME.left);
    expect(d.y(4)).toBeLessThan(d.y(3));
    expect(d.pill!.y).toBeLessThan(d.now!.y);
  });
  it("an area over the line and a way to the target only where there is one", () => {
    expect(drawReach({ standing: at(3.62), terms, target: 3.75, ...box }).way).not.toBe("");
    expect(drawReach({ standing: at(2), terms: [], target: 3.75, ...box }).way).toBe("");
    expect(drawReach({ standing: at(3.62, { done: 132, left: 0 }), terms, target: 3.75, ...box }).area).toBe("");
  });
  it("without a plan it looks one term ahead and promises no end", () => {
    const d = drawReach({ standing: at(3.62, { plan: null, left: null }), terms, target: 3.75, ...box });
    expect(d.span).toBeLessThan(70);
    expect(d.best).toBeNull();
  });
  it("everything stays inside the plot, with the ceiling's words above its line", () => {
    for (const gpa of [1.2, 2, 2.6, 3, 3.4, 3.62, 3.74, 3.75, 3.9, 4])
      for (const target of [2, 2.5, 3, 3.38, 3.5, 3.75, 3.9, 4])
        for (const done of [12, 41, 90, 126]) {
          const d = drawReach({ standing: at(gpa, { done, graded: done, left: 132 - done }), terms: [], target, ...box });
          const ys = [...d.area.matchAll(/ (-?[\d.]+)/g)].map((m) => Number(m[1]));
          for (const y of [...ys, d.pill!.y, d.now!.y]) {
            expect(y).toBeGreaterThanOrEqual(FRAME.top - 0.1);
            expect(y).toBeLessThanOrEqual(box.height - FRAME.road + 0.1);
          }
          expect(d.best!.y).toBeLessThan(Math.min(...ys));
          expect(d.best!.y).toBeGreaterThan(12);
        }
  });
});

describe("a grade under the GPA never seems to lift it", () => {
  // the record says 3.62; its rows, read from the file, come to 3.64
  const courses = [{ code: "A", creditHours: 9, grade: "A", semester: "1446" }, { code: "B", creditHours: 7, grade: "B+", semester: "1446" }];
  it("the record's own number is the base when the rows tell another", () => {
    const s = standingOf({ gpa: 3.62, courses, earnedHours: 16, planHours: 132, termHours: 3 });
    expect(s.points / s.graded).toBeCloseTo(3.62);
    expect(afterTerm(s, [{ code: "C", credits: 3, points: 3.5 }]).gpa).toBeLessThan(3.62);
  });
  it("a change is what the two written numbers differ by", () => {
    expect(seenChange(3.616, 3.6349)).toBe(0.01);
    expect(seenChange(3.62, 3.6249)).toBe(0);
  });
});
