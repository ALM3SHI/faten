/**
 * Sends JavaScript errors from students' browsers to the backend
 * (POST /api/reports/client-error → backend/services/client_reports.py), so a
 * page that breaks shows up on the admin dashboard instead of going unnoticed.
 *
 * Kept free of Firebase and lib/api.ts so the root layout can load it cheaply.
 * Sends no uid, no token and no page query string; at most a few reports per
 * page load, each distinct error once.
 */

import { isMissingPart } from "@/lib/missing-part";

const API_ORIGIN = process.env.NEXT_PUBLIC_AGENT_BASE_URL || "http://localhost:8000";
const ENDPOINT = `${API_ORIGIN}/api/reports/client-error`;
const MAX_PER_PAGE = 8;

export type ErrorKind = "error" | "unhandledrejection" | "react";

export interface ClientErrorReport {
  kind: ErrorKind;
  message: string;
  source: string;
  line: number;
  stack: string;
  path: string;
}

/** Noise that isn't a bug in the site: browser quirks, extensions, offline, aborts. */
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i, // cross-origin script without details
  /AbortError|The user aborted|signal is aborted/i,
  /Failed to fetch|NetworkError|Load failed|تعذّر الاتصال بالخادم/i,
];
const EXTENSION_SOURCE = /^(chrome|moz|safari|safari-web)-extension:/;

const sent = new Set<string>();
let count = 0;

function describe(value: unknown): { message: string; stack: string } {
  if (value instanceof Error) return { message: `${value.name}: ${value.message}`, stack: value.stack ?? "" };
  if (typeof value === "string") return { message: value, stack: "" };
  try {
    return { message: JSON.stringify(value)?.slice(0, 300) ?? String(value), stack: "" };
  } catch {
    return { message: String(value), stack: "" };
  }
}

/** The report to send, or null when it is noise. Exported for tests. */
export function buildReport(
  kind: ErrorKind,
  value: unknown,
  where: { source?: string; line?: number; path?: string } = {},
): ClientErrorReport | null {
  const { message, stack } = describe(value);
  const source = where.source ?? "";
  // An ApiError is the server's answer, already shown to the student and logged there.
  if (value instanceof Error && value.name === "ApiError") return null;
  if (!message.trim() || IGNORED.some((re) => re.test(message))) return null;
  // a part of the site that did not come without a network is not a fault; with one, it is counted
  if (isMissingPart(value) && typeof navigator !== "undefined" && navigator.onLine === false) return null;
  if (EXTENSION_SOURCE.test(source) || /(chrome|moz)-extension:\/\//.test(stack)) return null;
  return {
    kind,
    message: message.slice(0, 300),
    source: source.split("?")[0],
    line: where.line ?? 0,
    stack: stack.slice(0, 1500),
    path: where.path ?? (typeof location !== "undefined" ? location.pathname : ""),
  };
}

function send(report: ClientErrorReport): void {
  const key = `${report.kind}|${report.message}|${report.source}|${report.line}`;
  if (sent.has(key) || count >= MAX_PER_PAGE) return;
  sent.add(key);
  count++;
  const body = JSON.stringify(report);
  try {
    // text/plain keeps it a "simple" request: no CORS preflight, and
    // sendBeacon still delivers it when the page is closing.
    const blob = new Blob([body], { type: "text/plain" });
    if (typeof navigator !== "undefined" && navigator.sendBeacon?.(ENDPOINT, blob)) return;
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  } catch {
    /* reporting must never throw */
  }
}

/** For React error boundaries (app/error.tsx, app/global-error.tsx). */
export function reportError(value: unknown, kind: ErrorKind = "react"): void {
  const report = buildReport(kind, value);
  if (report) send(report);
}

let installed = false;

/** Listen for uncaught errors and rejected promises on this page. */
export function installErrorReporter(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e: ErrorEvent) => {
    const report = buildReport("error", e.error ?? e.message, { source: e.filename, line: e.lineno });
    if (report) send(report);
  });
  window.addEventListener("unhandledrejection", (e: PromiseRejectionEvent) => {
    const report = buildReport("unhandledrejection", e.reason);
    if (report) send(report);
  });
}

/** Tests only. */
export function resetErrorReporter(): void {
  sent.clear();
  count = 0;
}

export const __test = { send, MAX_PER_PAGE };
