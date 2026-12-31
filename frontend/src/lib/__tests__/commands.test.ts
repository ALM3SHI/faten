import { describe, expect, it } from "vitest";
import { COMMANDS, courseCommands, normalize, roomCommands, searchCommands } from "@/lib/commands";
import { ACCOUNT_LINKS, FORWARDS, SECTIONS } from "@/lib/nav";

describe("command palette", () => {
  it("can reach every page of the app", () => {
    const hrefs = new Set(COMMANDS.map((c) => c.href));
    for (const section of SECTIONS) {
      for (const page of section.pages) {
        if (!FORWARDS.has(page.href)) expect(hrefs, page.href).toContain(page.href);
      }
    }
    for (const link of ACCOUNT_LINKS) expect(hrefs, link.href).toContain(link.href);
  });

  it("lists pages and actions before anything is typed, without the admin page", () => {
    const shown = searchCommands("");
    expect(shown.some((c) => c.href === "/dashboard")).toBe(true);
    expect(shown.some((c) => c.group === "actions")).toBe(true);
    expect(shown.some((c) => c.href === "/admin")).toBe(false);
    expect(searchCommands("", { admin: true }).some((c) => c.href === "/admin")).toBe(true);
  });

  it("finds a page by its name, by a keyword, and in English", () => {
    expect(searchCommands("الغياب")[0].href).toBe("/attendance");
    expect(searchCommands("حرمان")[0].href).toBe("/attendance");
    expect(searchCommands("gpa").map((c) => c.href)).toContain("/gpa");
    expect(searchCommands("خريطة")[0].href).toBe("/locations");
  });

  it("forgives hamza, ta marbuta, alef maqsura and diacritics", () => {
    expect(normalize("الإختبَارات")).toBe(normalize("الاختبارات"));
    expect(searchCommands("الاختبارات")[0].href).toBe("/exams");
    expect(searchCommands("الإختبارات")[0].href).toBe("/exams");
    expect(searchCommands("خريطه")[0].href).toBe("/locations");
  });

  it("needs every typed word to match", () => {
    expect(searchCommands("جلسة تركيز").some((c) => c.href === "/pomodoro")).toBe(true);
    expect(searchCommands("جلسة بطيخ").filter((c) => c.group !== "ask")).toEqual([]);
  });

  it("finds rooms once the map has loaded and links to them on the map", () => {
    const rooms = roomCommands([{ id: "Room_Library", label: "المكتبة" }, { id: "Room_12", label: "قاعة 12" }]);
    const found = searchCommands("مكتبة", { rooms });
    expect(found.find((c) => c.group === "rooms")?.href).toBe("/locations?target=Room_Library");
    expect(searchCommands("مكتبة").some((c) => c.group === "rooms")).toBe(false);
  });

  it("finds a course by its name, its code or its room, before anything else", () => {
    const courses = courseCommands([{ key: "CS3303", code: "CS 3303", name: "شبكات الحاسب", slots: [{ room: "B-112" }] }], () => "ما بقى لك غياب");
    for (const q of ["شبكات", "cs3303", "b-112"]) expect(searchCommands(q, { courses })[0], q).toMatchObject({ href: "/course?code=CS3303", hint: "ما بقى لك غياب" });
    // what is said beside it is not what it is looked up by
    expect(searchCommands("الغياب", { courses })[0].href).toBe("/attendance");
    expect(searchCommands("", { courses })[0].group).toBe("courses");
  });

  it("takes an action to where it is done", () => {
    const at = (q: string) => searchCommands(q).filter((c) => c.group === "actions").map((c) => c.href);
    expect(at("سجل غياب")).toContain("/attendance");
    expect(at("أضف اختبار")).toContain("/exams?add=1");
    expect(at("اشعارات")).toContain("/profile#notifications");
  });

  it("always offers to ask Faten about what was typed", () => {
    const last = searchCommands("متى الانسحاب؟").at(-1)!;
    expect(last.group).toBe("ask");
    // never in the address: it would reach the server's logs
    expect([last.href, last.ask]).toEqual(["/chat", "متى الانسحاب؟"]);
  });
});
