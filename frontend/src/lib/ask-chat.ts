/**
 * A question on its way to the chat from another page. It is handed over in
 * memory: in the address it would reach the server's logs and stay in the
 * browser's history.
 */
let waiting: string | null = null;
let open: ((question: string) => void) | null = null;

export const askChat = {
  hand(question: string) {
    const q = question.trim() || null;
    if (q && open) open(q);
    else waiting = q;
  },
  /** The chat is on the screen already: it is asked there and then. */
  whenOpen(ask: (question: string) => void) {
    open = ask;
    return () => {
      if (open === ask) open = null;
    };
  },
  /** The question, once. */
  take(): string | null {
    const q = waiting;
    waiting = null;
    return q;
  },
};
