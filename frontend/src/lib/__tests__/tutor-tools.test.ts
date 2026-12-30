import { describe, expect, it } from "vitest";
import { readingTime } from "@/components/tutor/tools/player";
import { placeTools, type LessonPart, type PartRole, type TeachingTool } from "@/lib/tutor";

const part = (role: PartRole): LessonPart => ({ role, origin: "lecture", md: "", pages: [] });
const tool = (kind: "table" | "try", after: PartRole | "", title: string) => ({ kind, after, title, origin: "added" }) as unknown as TeachingTool;
const titles = (roles: PartRole[], tools: TeachingTool[]) => placeTools(roles.map(part), tools).map((ts) => ts.map((t) => t.title));

describe("where a tool goes in the lesson", () => {
  it("under the first piece with its role", () => {
    expect(titles(["idea", "how", "example", "summary"], [tool("table", "how", "a"), tool("table", "idea", "b")])).toEqual([["b"], ["a"], [], []]);
  });
  it("before the summary when no piece has its role, and trying always comes last", () => {
    expect(titles(["idea", "how", "summary"], [tool("table", "compare", "a"), tool("table", "", "b"), tool("try", "idea", "t")])).toEqual([[], ["a", "b"], ["t"]]);
  });
  it("a lesson of one piece keeps them all", () => {
    expect(titles(["summary"], [tool("table", "how", "a")])).toEqual([["a"]]);
    expect(placeTools([], [tool("table", "how", "a")])).toEqual([]);
  });
});

it("a step stays long enough to be read, and never for ever", () => {
  expect(readingTime("")).toBe(1600);
  expect(readingTime("س".repeat(60))).toBe(3600);
  expect(readingTime("س".repeat(900))).toBe(9000);
});
