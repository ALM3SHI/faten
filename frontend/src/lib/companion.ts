/**
 * فطن's mind: from what the student's account already says, what is worth
 * telling them now, and where on the page it is. No model is asked and nothing
 * leaves the browser; every line can be traced to a rule here.
 *
 * He is a guide, not an advert, so he is held to these:
 *   - one thing at a time, the most pressing first;
 *   - a «must» (a lecture about to start, an exam tomorrow, the last absence)
 *     may bring him out by himself, a «tip» only once ever;
 *   - what was waved away does not come back until its time has passed;
 *   - thrown off the page, he returns that day only for a «must».
 */
import { count } from "@/lib/format-date";
import { whenLabel } from "@/lib/exams";
import type { Face } from "@/lib/fennec-pose";

export type Weight = "must" | "useful" | "tip";

export interface Situation {
  path: string;
  /** The account's data has arrived. */
  ready: boolean;
  hour: number;
  hasRecord: boolean;
  hasSchedule: boolean;
  /** Today's lecture in progress or next. */
  lecture: { name: string; inMin: number; room: string | null; roomHref: string } | null;
  lecturesLeft: number;
  /** Today's lecture that ended last, within a few hours, with no absence on it. */
  ended?: { code: string; name: string; day: string } | null;
  exam: { subject: string; days: number; studied: boolean } | null;
  exams: number;
  /** The course closest to being barred from its final. */
  absence: { name: string; remaining: number; over: boolean } | null;
  /** Study sessions of this week whose day has passed undone. */
  missed: number;
  sessionsToday: number;
  hasPlan: boolean;
  focusing: boolean;
  gpa: number;
  target: number;
  /** What can be pointed at on this page: the names in data-fennec. */
  here: ReadonlySet<string>;
}

export interface Hint {
  id: string;
  weight: Weight;
  face: Face;
  text: string;
  /** What he goes to and points at (data-fennec), when it is on this page. */
  at?: string;
  /** Where it is otherwise. */
  go?: string;
  /** The button in his bubble; it presses `at`, or goes to `go`. */
  label?: string;
  /** What the other button says, when it is an answer and not «مو الحين». */
  no?: string;
  /** The button marks this course absent on this day: he does it himself. */
  absent?: { code: string; day: string };
  /** Hours before it may be said again. Tips are said once. */
  again: number;
}

/** «جلسة وحدة», not «1 جلسة»: he is talking. */
const many = (n: number, one: string, plural: string, two: string) => (n === 1 ? `${one} وحدة` : count(n, one, plural, two));
const soon = (m: number) => many(m, "دقيقة", "دقايق", "دقيقتين");

/** A room's code in one piece, read left to right inside the sentence. */
const room = (code: string) => `\u2066${code.replace(/-/g, "\u2011")}\u2069`;

/** Everything true right now, most pressing first. */
export function thoughts(s: Situation): Hint[] {
  if (!s.ready) return [];
  const out: Hint[] = [];
  const add = (when: unknown, hint: Hint) => {
    if (when) out.push(hint);
  };
  const at = (name: string) => (s.here.has(name) ? name : undefined);
  const { lecture, exam, absence } = s;

  // ── must: it costs the student something to miss it ──
  add(lecture && lecture.inMin > 0 && lecture.inMin <= 40, {
    id: `lecture:${lecture?.name}`,
    weight: "must",
    face: "listen",
    text: `محاضرة ${lecture?.name} بعد ${soon(lecture?.inMin ?? 0)}${lecture?.room ? `، قاعة ${room(lecture.room)}. تبغى تعرف الطريق؟` : "."}`,
    at: lecture?.room ? at("room") : undefined,
    go: lecture?.room ? lecture.roomHref : undefined,
    label: lecture?.room ? "ورّني القاعة" : undefined,
    again: 6,
  });
  add(exam && exam.days >= 0 && exam.days <= 1, {
    id: `exam-now:${exam?.subject}`,
    weight: "must",
    face: "firm",
    text: exam?.days === 0 ? `اليوم اختبار ${exam.subject}. راجع النقاط الأخيرة، وأنا معك.` : `بكرة اختبار ${exam?.subject}. خلنا نسوي مراجعة أخيرة.`,
    at: at("study-drop"),
    go: "/study",
    label: "نراجع الحين",
    again: 8,
  });
  add(absence && (absence.over || absence.remaining === 0), {
    id: `absence:${absence?.name}:${absence?.over ? "over" : "last"}`,
    weight: "must",
    face: "worried",
    text: absence?.over ? `تعدّيت حد الغياب في ${absence.name}. كلّم أستاذ المادة قبل لا يفوت الوقت.` : `انتبه! ما بقى لك ولا غياب في ${absence?.name}. الجاي يحرمك من النهائي.`,
    at: at("absence"),
    go: "/attendance",
    label: s.here.has("absence") ? undefined : "شوف غيابك",
    again: 72,
  });

  // ── the first steps: nothing else works without them ──
  add(!s.hasRecord && s.path !== "/profile", {
    id: "start-record",
    weight: "useful",
    face: "happy",
    text: "أهلاً! ارفع سجلك مرة وحدة، وأنا أعبّي لك الموقع كله.",
    at: at("upload-record"),
    go: "/transcript",
    label: "أرفع سجلي",
    again: 20,
  });
  add(s.hasRecord && !s.hasSchedule, {
    id: "start-schedule",
    weight: "useful",
    face: "happy",
    text: "باقي جدولك بس. ارفعه وأذكّرك بمحاضراتك وأحسب لك غيابك.",
    at: at("upload-schedule"),
    go: "/schedule",
    label: "أرفع جدولي",
    again: 20,
  });

  // ── useful: the next good move ──
  add(s.ended, {
    id: `attended:${s.ended?.code}:${s.ended?.day}`,
    weight: "useful",
    face: "listen",
    text: `خلصت محاضرة ${s.ended?.name}. حضرتها؟`,
    label: "لا، سجّل غيابي",
    no: "إيه حضرت",
    absent: s.ended ? { code: s.ended.code, day: s.ended.day } : undefined,
    again: 24 * 30,
  });
  add(exam && exam.days >= 2 && exam.days <= 7 && !exam.studied && s.path !== "/study", {
    id: `exam-week:${exam?.subject}`,
    weight: "useful",
    face: "think",
    text: `اختبار ${exam?.subject} ${whenLabel(exam?.days ?? 0)}، وما بدينا فيه. نبدأ بمحاضرة وحدة؟`,
    at: at("exam-next"),
    go: "/study",
    label: "يلا نبدأ",
    again: 20,
  });
  add(exam && exam.days >= 2 && exam.days <= 7 && s.path === "/study", {
    id: `exam-drop:${exam?.subject}`,
    weight: "useful",
    face: "listen",
    text: `عندك ${exam?.subject} ${whenLabel(exam?.days ?? 0)}. حط ملف محاضرتها هنا وأشرحها لك.`,
    at: at("study-drop"),
    again: 20,
  });
  add(s.missed >= 2, {
    id: "missed",
    weight: "useful",
    face: "think",
    text: `فاتتك ${many(s.missed, "جلسة", "جلسات", "جلستين")} هذا الأسبوع. عادي، أعيد ترتيب الباقي لك؟`,
    at: at("rebuild"),
    go: "/time",
    label: s.here.has("rebuild") ? "رتّبها" : "نشوف أسبوعي",
    again: 30,
  });
  add(s.hasRecord && s.hasSchedule && !s.hasPlan, {
    id: "no-plan",
    weight: "useful",
    face: "listen",
    text: "مواد وجدول وكل شي جاهز. أبني لك أسبوع مذاكرة على وقتك؟",
    at: at("build-week"),
    go: "/time",
    label: "ابنِ أسبوعي",
    again: 48,
  });
  add(s.hasSchedule && s.exams === 0 && (s.path === "/exams" || s.path === "/dashboard" || s.path === "/time"), {
    id: "no-exams",
    weight: "useful",
    face: "listen",
    text: "ما عندي مواعيد اختباراتك. سجّلها هنا وأوزّع لك المراجعة قبلها.",
    at: at("add-exam"),
    go: "/exams",
    label: "أضيف اختبار",
    again: 72,
  });
  add(s.sessionsToday > 0 && s.hour >= 16 && s.hour < 23 && !s.focusing && (s.path === "/dashboard" || s.path === "/time"), {
    id: "session-today",
    weight: "useful",
    face: "happy",
    text: `باقي لك ${many(s.sessionsToday, "جلسة", "جلسات", "جلستين")} اليوم. أول وحدة أصعبها، والباقي أهون.`,
    at: at("session"),
    label: s.here.has("session") ? "ابدأها" : undefined,
    again: 20,
  });

  // ── tips: how a page works, said once ──
  const tip = (path: string, id: string, face: Face, text: string, target?: string, label?: string) =>
    add(s.path === path && (!target || s.here.has(target)), { id: `tip:${id}`, weight: "tip", face, text, at: target, label, again: Infinity });
  tip("/dashboard", "sun", "happy", "اسحب الشمس على يومك، وأنا أركض تحتها وأقول لك وش عندك.");
  tip("/gpa", "grades", "happy", "غيّر أي درجة هنا، وشوفني كيف أطلع الجبل أو أنزل.", "grades");
  tip("/locations", "map", "listen", "اكتب رقم القاعة، وأمشي قدامك لين بابها.", "map-search");
  tip("/advisor", "advisor", "think", "اضغط هنا، وأحسب لك وش تسجّل الفصل الجاي ومتى تتخرج.", "advisor-run");
  tip("/pomodoro", "focus", "calm", "إذا بديت أسكت وأقعد جنبك لين يخلص الوقت.", "focus-start");
  tip("/attendance", "lanterns", "listen", "كل فانوس مولّع غياب باقي لك. إذا غبت سجّله هنا.", "absence-add");
  tip("/study", "study", "listen", "حط أي محاضرة هنا، وأشرحها لك خطوة خطوة.", "study-drop");
  return out;
}

/** What he says about a thing he was sent to show: the student asked, and this is where it is. */
export const SHOWN: Record<string, string> = {
  "absence-add": "هنا تسجّل غيابك. اضغط، واختر اليوم.",
  "add-exam": "هنا تضيف اختبارك، وأوزّع لك مراجعته.",
  "build-week": "اضغط هنا، وأبني لك أسبوعك.",
  rebuild: "من هنا أعيد ترتيب أسبوعك على وقتك.",
  grades: "غيّر أي درجة هنا، ومعدلك يتغير قدامك.",
  "map-search": "اكتب رقم القاعة هنا، وأمشي قدامك لها.",
  "advisor-run": "اضغط هنا، وأحسب لك وش تسجّل ومتى تتخرج.",
  "study-drop": "حط ملف المحاضرة هنا، وأشرحها لك.",
  "focus-start": "اضغط وابدأ. أقعد جنبك ساكت لين تخلص.",
  "upload-record": "ارفع سجلك هنا مرة وحدة.",
  "upload-schedule": "ارفع جدولك هنا، وأعرف محاضراتك.",
};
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

/** A page explained, thing by thing, in the order one uses it. Only what is on it now. */
const PAGES: Record<string, { at: string; text: string }[]> = {
  "/dashboard": [
    { at: "room", text: "محاضرتك الجاية هنا. اضغط وأوديك لقاعتها." },
    { at: "day-list", text: "هذا يومك بالترتيب. خلّص جلسة؟ علّمها. غبت؟ سجّلها." },
    { at: "exam-next", text: "أقرب اختبار عندك، وكم باقي عليه." },
  ],
  "/time": [
    { at: "exam-next", text: "أقرب اختبار، وعليه أرتّب مذاكرتك." },
    { at: "week-days", text: "كل عمود يوم. اضغط اليوم وشوف وش فيه." },
    { at: "build-week", text: "أول مرة؟ اضغط هنا وأبني لك أسبوعك على وقت فراغك." },
    { at: "rebuild", text: "تغيّر شي أو فاتك يوم؟ من هنا أعيد ترتيبه." },
  ],
  "/attendance": [
    { at: "absence", text: "انتبه لهذي المادة، قربت من الحد." },
    { at: "absence-add", text: "غبت؟ سجّلها هنا، وأقول لك كم باقي." },
  ],
  "/exams": [{ at: "add-exam", text: "أضف اختبارك هنا، وأوزّع لك مراجعته على الأيام قبله." }],
  "/gpa": [{ at: "grades", text: "جرّب درجاتك هنا قبل ما تطلع. كل تغيير يحسب لك المعدل على طول." }],
  "/locations": [{ at: "map-search", text: "اكتب رقم القاعة أو اسم الدكتور، وأرسم لك الطريق." }],
  "/advisor": [
    { at: "advisor-run", text: "ابدأ من هنا: أقرأ سجلك وخطتك وأحسب لك كل شي." },
    { at: "advisor-courses", text: "هذي المواد اللي أنصحك تسجّلها، مرتبة بالأهم. اضغط المادة وتشوف ليش." },
    { at: "advisor-road", text: "وهذا طريقك للتخرج فصل فصل. بدّل بين المسارات وشوف كيف يتغير." },
    { at: "advisor-more", text: "وهنا تفحص جدولك قبل التسجيل، وتقارن التخصصات والمحاضرين." },
  ],
  "/study": [
    { at: "study-today", text: "هذي جلستك اليوم: اخترتها من اختباراتك واللي ما أتقنته." },
    { at: "study-drop", text: "محاضرة جديدة؟ حط ملفها هنا وأسوي منها درس كامل." },
    { at: "study-files", text: "كل محاضراتك هنا، وكم أتقنت من كل وحدة." },
  ],
  "/chat": [
    { at: "chat-box", text: "اسألني هنا بلهجتك: غيابك، جدولك، اللوائح، أو خطة لأسبوعك." },
    { at: "chat-attach", text: "وترسل لي سجلك أو جدولك أو محاضرة من هنا، وأقرأها لك." },
  ],
  "/pomodoro": [{ at: "focus-start", text: "اضغط وابدأ جلستك. أسكت وأقعد جنبك لين تخلص." }],
  "/transcript": [{ at: "upload-record", text: "ارفع سجلك هنا مرة وحدة، وأعبّي لك الموقع كله." }],
  "/schedule": [{ at: "upload-schedule", text: "ارفع جدولك هنا، وأعرف محاضراتك وقاعاتها." }],
};
export const guide = (s: Pick<Situation, "path" | "here">) => (PAGES[s.path] ?? []).filter((x) => s.here.has(x.at));

export interface Memory {
  /** When each hint was last said or waved away, in ms. */
  said: Record<string, number>;
}

/** The one to say, or nothing. `only`: he was sent away and may come for a must. */
export function pick(all: Hint[], { said }: Memory, now: number, only: Weight[] = ["must", "useful", "tip"]): Hint | null {
  return all.find((h) => only.includes(h.weight) && (said[h.id] === undefined || now - said[h.id] > h.again * 3_600_000)) ?? null;
}

/** What he answers when he is asked how things stand. */
export function brief(s: Situation): string {
  if (!s.ready) return "لحظة، أجيب بياناتك…";
  if (!s.hasRecord && !s.hasSchedule) return "ما أعرف عنك شي للحين. ارفع سجلك وجدولك ونبدأ.";
  const parts: string[] = [];
  if (s.lecturesLeft) parts.push(`باقي لك ${many(s.lecturesLeft, "محاضرة", "محاضرات", "محاضرتين")} اليوم`);
  if (s.sessionsToday) parts.push(`${many(s.sessionsToday, "جلسة", "جلسات", "جلستين")} للمذاكرة`);
  const day = parts.length ? parts.join(" و") : "يومك فاضي من المحاضرات والجلسات";
  const exam = s.exam ? `، وأقرب اختبار ${s.exam.subject} ${whenLabel(s.exam.days)}` : "";
  const risk = s.absence && (s.absence.over || s.absence.remaining <= 1) ? `. وانتبه لغياب ${s.absence.name}` : "";
  return `${day}${exam}${risk}.`;
}
