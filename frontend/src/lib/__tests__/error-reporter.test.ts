import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __test, buildReport, reportError, resetErrorReporter } from "@/lib/error-reporter";

describe("buildReport", () => {
  it("describes a real error without the query string", () => {
    const r = buildReport("error", new TypeError("x is undefined"), {
      source: "https://fatenai.web.app/_next/static/chunks/a.js?v=1", line: 7, path: "/gpa/",
    });
    expect(r).toMatchObject({ kind: "error", message: "TypeError: x is undefined", source: "https://fatenai.web.app/_next/static/chunks/a.js", line: 7, path: "/gpa/" });
  });

  it.each([
    ["ResizeObserver loop completed with undelivered notifications."],
    ["Script error."],
    ["TypeError: Failed to fetch"],
    ["ChunkLoadError: Loading chunk 12 failed."],
  ])("ignores browser noise: %s", (msg) => {
    expect(buildReport("error", msg, { path: "/" })).toBeNull();
  });

  it("ignores extensions and the server's own answers", () => {
    expect(buildReport("error", "boom", { source: "chrome-extension://abc/x.js", path: "/" })).toBeNull();
    const api = new Error("الملف ليس PDF.");
    api.name = "ApiError";
    expect(buildReport("unhandledrejection", api, { path: "/" })).toBeNull();
  });
});

describe("sending", () => {
  const beacon = vi.fn(() => true);
  beforeEach(() => {
    resetErrorReporter();
    beacon.mockClear();
    vi.stubGlobal("navigator", { sendBeacon: beacon });
    vi.stubGlobal("location", { pathname: "/chat/" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends each distinct error once, as text/plain, and caps a page", async () => {
    reportError(new Error("same"));
    reportError(new Error("same"));
    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, blob] = beacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toMatch(/\/api\/reports\/client-error$/);
    expect(blob.type).toBe("text/plain");
    expect(JSON.parse(await blob.text())).toMatchObject({ kind: "react", message: "Error: same", path: "/chat/" });

    for (let i = 0; i < 20; i++) reportError(new Error(`e${i}`));
    expect(beacon).toHaveBeenCalledTimes(__test.MAX_PER_PAGE);
  });
});
