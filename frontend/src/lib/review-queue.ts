/**
 * «مراجعة اليوم» may be a few questions from more than one lecture. The lesson
 * page holds one lecture, so the ones after it wait here, and it offers the
 * next when its own questions are done (app/tutor/page.tsx).
 */
export interface Waiting {
  id: string;
  title: string;
}
let waiting: Waiting[] = [];

export const reviewQueue = {
  set(next: Waiting[]) {
    waiting = next;
  },
  /** The lecture to review after this one. */
  after(id: string): Waiting | null {
    return waiting.find((w) => w.id !== id) ?? null;
  },
  /** This one is open: it waits no more. */
  opened(id: string) {
    waiting = waiting.filter((w) => w.id !== id);
  },
};
