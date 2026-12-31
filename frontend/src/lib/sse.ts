/** Minimal Server-Sent Events parser for `data: {json}\n\n` streams. */

export interface ChatStreamEvent {
  type: "token" | "status" | "step" | "done" | "error";
  text?: string;
  tool?: string;
  /** What the tool is asked about. */
  about?: string;
  /** On a step: whether the tool worked. */
  ok?: boolean;
  message?: string;
  response?: unknown;
}

/** Split a buffer into complete events; returns the unconsumed remainder. */
export function parseSse(buffer: string): { events: ChatStreamEvent[]; rest: string } {
  const events: ChatStreamEvent[] = [];
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    const data = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) continue;
    try {
      events.push(JSON.parse(data));
    } catch {
      /* ignore malformed event */
    }
  }
  return { events, rest };
}
