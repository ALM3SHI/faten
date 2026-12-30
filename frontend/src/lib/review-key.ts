/** The key of a review before an exam: what «تم» and the timer pass back. Apart from
 * lib/study-plan.ts so finishing a session does not load the whole planner. */

export function reviewKey(date: string, examId: string, minutes: number): string {
  return `review|${date}|${examId}|${minutes}`;
}

export function parseReviewKey(key: string): { date: string; examId: string; minutes: number } | null {
  const [tag, date, examId, minutes] = key.split("|");
  return tag === "review" && date && examId ? { date, examId, minutes: Number(minutes) || 0 } : null;
}
