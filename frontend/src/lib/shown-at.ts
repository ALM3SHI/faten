// apart from lib/companion.ts, so that a page which only sends him somewhere does not load all he can say
/** What there is to show first on the page a path opens. */
const FIRST: Record<string, string[]> = {
  "/attendance": ["absence-add"],
  "/exams": ["add-exam"],
  "/time": ["build-week", "rebuild"],
  "/plan": ["build-week", "rebuild"],
  "/gpa": ["grades"],
  "/locations": ["map-search"],
  "/advisor": ["advisor-run"],
  "/study": ["study-drop"],
  "/pomodoro": ["focus-start"],
  "/transcript": ["upload-record"],
  "/schedule": ["upload-schedule"],
};
export const shownAt = (path: string, hasPlan: boolean): string | null => {
  const names = FIRST[path.split(/[?#]/)[0].replace(/\/$/, "")] ?? [];
  return (hasPlan ? names.at(-1) : names[0]) ?? null;
};
