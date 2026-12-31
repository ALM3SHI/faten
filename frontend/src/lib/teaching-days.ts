/**
 * On which days lectures are held. The dates are the official calendar's
 * (uqu-calendar-data.ts), written out here because every page that shows a day
 * needs these few and not the whole calendar; pause.test.ts keeps the two the
 * same. A new calendar: change both.
 */

/** Each term: its first day, the first day of its final exams, and their last. */
export const TERMS: [string, string, string][] = [
  ["2026-08-23", "2026-12-27", "2027-01-07"],
  ["2027-01-17", "2027-06-13", "2027-06-24"],
];
/** What stops the lectures inside or after a term, holidays first. */
export const PAUSES: [title: string, from: string, to: string | null][] = [
  ["إجازة اليوم الوطني", "2026-09-23", "2026-09-24"],
  ["إجازة الخريف", "2026-11-19", "2026-11-28"],
  ["إجازة منتصف العام الدراسي", "2027-01-07", "2027-01-16"],
  ["إجازة يوم التأسيس", "2027-02-21", "2027-02-22"],
  ["إجازة عيد الفطر", "2027-02-23", "2027-03-13"],
  ["إجازة عيد الأضحى", "2027-05-03", "2027-05-22"],
  ["إجازة نهاية العام الدراسي", "2027-06-24", null],
  ["الاختبارات النهائية", "2026-12-27", "2027-01-07"],
  ["الاختبارات النهائية", "2027-06-13", "2027-06-24"],
];

/** Past the last term we know, this long is taken for the summer; after it we do not know, and say nothing. */
const SUMMER_DAYS = 45;

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (iso: string, plus = 0) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d + plus);
};

/** What stops the lectures on a day, and its last day: a holiday or the final exams. */
export function pauseOn(date: Date): { title: string; until: Date | null } | null {
  const day = key(date);
  const p = PAUSES.find(([, from, to]) => day >= from && day <= (to ?? from));
  return p ? { title: p[0], until: p[2] ? dayOf(p[2]) : null } : null;
}

/** Whether lectures are held on a day: not in a holiday, in final exams, or between terms. */
export function teachesOn(date: Date): boolean {
  const day = key(date);
  if (TERMS.some(([start, finals]) => day >= start && day < finals)) return pauseOn(date) === null;
  return day > key(dayOf(TERMS[TERMS.length - 1][2], SUMMER_DAYS));
}
