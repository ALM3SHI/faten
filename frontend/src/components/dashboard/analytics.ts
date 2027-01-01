/** What went wrong with a request about the record, and what to do about it. */

import { ApiError } from "@/lib/api";

type AnalyticsErrorKind = "migration" | "network" | "server";

export type AnalyticsError = { kind: AnalyticsErrorKind; detail: string };

// ──────────────────────────────────────────────────────────────────
// Small helpers
// ──────────────────────────────────────────────────────────────────

/** Classify a thrown fetch error into a UI branch.
 *
 * The api helper throws ApiError carrying the HTTP status (0 = network)
 * and the server's Arabic `detail`. Older error shapes are still sniffed
 * from the message text. A 422 means the user's persisted transcript
 * still holds pre-purge 5.0-scale numbers and needs re-upload.
 */
export function classifyError(err: unknown): AnalyticsError {
  const msg = err instanceof Error ? err.message : String(err);
  if (err instanceof ApiError) {
    if (err.status === 422) return { kind: "migration", detail: msg };
    if (err.status === 0) return { kind: "network", detail: msg };
  }
  if (/422|unprocessable|less than or equal|ge=|le=/i.test(msg)) {
    return { kind: "migration", detail: msg };
  }
  if (/failed to fetch|networkerror|typeerror.*fetch/i.test(msg)) {
    return { kind: "network", detail: msg };
  }
  return { kind: "server", detail: msg };
}
