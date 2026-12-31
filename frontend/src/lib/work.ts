import type { Tool } from "@/components/fennec/desk";
import { addDays, weekdayAr } from "@/lib/exams";
import { cardsOf, type ResultCard, type ToolLog } from "@/lib/result-cards";

/**
 * What فطن does for an answer, in his own words. The server says which tool
 * the agent runs, and on what (routers/chat.py); this gives each one what he
 * says while he is at it, what he says when it is done, the sign of the page
 * it belongs to (components/look/page-icons.tsx), and what is worth asking
 * next when the result itself does not say. Only what really ran is ever shown.
 */
export interface Job {
  doing: string;
  /** For the line under an answer: «راجع: جدولك، اللوائح». */
  done: string;
  sign: string;
  /** What his paws do meanwhile (components/fennec/desk.ts). */
  hands: Tool;
  /** It changed something of the student's. */
  changed?: boolean;
  next?: string[];
}

export interface Step {
  tool: string;
  /** The student's own words or a course: what he looks for. */
  about?: string;
  /** How it went, once the server says so. */
  ok?: boolean;
}

const JOBS: Record<string, Job> = {
  search_regulations: { doing: "أبحث في اللوائح", done: "اللوائح", sign: "/study", hands: "leaf", next: ["وش الاستثناءات؟", "وش أسوي لو صار لي ظرف؟"] },
  get_calendar_info: { doing: "أراجع التقويم الجامعي", done: "التقويم الجامعي", sign: "/schedule", hands: "leaf", next: ["متى آخر يوم للانسحاب؟", "متى تبدأ الإجازة؟"] },
  get_attendance_status: { doing: "أحسب غيابك", done: "غيابك", sign: "/attendance", hands: "count", next: ["كم نسبة الغياب اللي تحرمني؟"] },
  record_absence: { doing: "أسجّل غيابك", done: "سجّلت غيابك", sign: "/attendance", hands: "write", changed: true },
  get_day_schedule: { doing: "أراجع جدولك", done: "جدولك", sign: "/schedule", hands: "leaf" },
  get_university_news: { doing: "أجيب أخبار الجامعة", done: "أخبار الجامعة", sign: "/community", hands: "type" },
  get_course_info: { doing: "أبحث عن المقرر", done: "وصف المقرر", sign: "/course", hands: "type", next: ["وش رأي الطلاب فيه؟"] },
  get_course_reviews: { doing: "أقرأ تقييمات الطلاب", done: "تقييمات الطلاب", sign: "/community", hands: "leaf" },
  predict_gpa_pathway: { doing: "أحسب مسار معدلك", done: "حسبة معدلك", sign: "/gpa", hands: "count", next: ["أي مادة ترفع معدلي أكثر؟"] },
  get_student_data: { doing: "أراجع سجلك", done: "سجلك", sign: "/transcript", hands: "leaf" },
  analyze_transcript: { doing: "أحلل سجلك", done: "سجلك", sign: "/transcript", hands: "count", next: ["أي مادة أعيدها أول؟", "كيف أرفع معدلي هالفصل؟"] },
  get_gpa_history: { doing: "أراجع تطور معدلك", done: "تطور معدلك", sign: "/gpa", hands: "count", next: ["كيف أرفعه هالفصل؟"] },
  get_upcoming_exams: { doing: "أراجع اختباراتك", done: "اختباراتك", sign: "/exams", hands: "leaf" },
  add_upcoming_exam: { doing: "أسجّل اختبارك", done: "سجّلت اختبارك", sign: "/exams", hands: "write", changed: true },
  create_study_plan: { doing: "أرتّب لك أسبوع", done: "أسبوعك وجدولك", sign: "/schedule", hands: "write" },
  // two an old conversation may still show
  generate_semester_master_plan: { doing: "أرتّب لك أسبوع", done: "أسبوعك وجدولك", sign: "/schedule", hands: "write" },
  modify_study_session: { doing: "أعدّل خطتك", done: "عدّلت خطتك", sign: "/schedule", hands: "write", changed: true },
  complete_task: { doing: "أعلّم الجلسة منجزة", done: "علّمت الجلسة منجزة", sign: "/schedule", hands: "write", changed: true },
  get_graduation_progress: { doing: "أحسب وش باقي لك", done: "خطة تخصصك", sign: "/advisor", hands: "count", next: ["وش أسجّل الفصل الجاي؟"] },
  get_academic_plan: { doing: "أفتح خطة تخصصك", done: "خطة تخصصك", sign: "/advisor", hands: "leaf", next: ["متى أتخرج؟"] },
  update_profile: { doing: "أحدّث بياناتك", done: "حدّثت بياناتك", sign: "/profile", hands: "write", changed: true },
  update_learning_preferences: { doing: "أحدّث تفضيلاتك", done: "حدّثت تفضيلاتك", sign: "/profile", hands: "write", changed: true },
  update_course_grade: { doing: "أحدّث الدرجة", done: "حدّثت الدرجة", sign: "/transcript", hands: "write", changed: true },
  add_semester_gpa: { doing: "أسجّل معدل الفصل", done: "سجّلت معدل الفصل", sign: "/gpa", hands: "write", changed: true },
  add_course: { doing: "أضيف المادة", done: "أضفت المادة", sign: "/course", hands: "write", changed: true },
  remember_fact: { doing: "أحفظها عندي", done: "حفظتها عندي", sign: "/profile", hands: "write", changed: true },
  forget_fact: { doing: "أنساها", done: "نسيتها", sign: "/profile", hands: "write", changed: true },
};
const OTHER: Job = { doing: "أشتغل على طلبك", done: "طلبك", sign: "/study", hands: "type" };
/** Not work the student asked about: what the app does with the answer. */
const SILENT = new Set(["emit_client_action", "navigate_to_page", "open_page", "send_notification", "change_theme", "__reset__"]);

export const isWork = (tool: string | undefined): tool is string => Boolean(tool) && !SILENT.has(tool!);
export const jobOf = (tool: string): Job => JOBS[tool] ?? OTHER;

/** The steps behind an answer, each once, in the order they ran. A failed one is left out: nothing came of it. */
export function stepsOf(actions: { tool?: string; args?: Record<string, unknown>; result?: unknown }[] | undefined): Step[] {
  const out: Step[] = [];
  for (const a of Array.isArray(actions) ? actions : []) {
    if (!isWork(a?.tool) || (a.result as { success?: boolean } | null)?.success === false) continue;
    const about = [a.args?.query, a.args?.course].find((v): v is string => typeof v === "string" && v.trim() !== "" && v.length <= 60);
    if (!out.some((s) => s.tool === a.tool && s.about === about)) out.push({ tool: a.tool, about });
  }
  return out;
}

/** What the result itself leads to. */
function fromCard(c: ResultCard): string[] {
  switch (c.kind) {
    case "absence":
      return c.row.remaining <= 1 && !c.excused ? ["كيف أقدّم عذر لغيابي؟"] : [];
    case "left": {
      const [r] = c.rows;
      if (r.level === "deprived") return [`وش أسوي إذا تعدّيت حد الغياب في ${r.name}؟`];
      return r.remaining <= 1 ? [`لو صار لي ظرف في ${r.name}، كيف أقدّم عذر؟`] : ["كم نسبة الغياب اللي تحرمني؟"];
    }
    case "day":
      return [...(c.lectures.length > 1 ? ["متى أقدر أذاكر بينها؟"] : []), `وش عندي يوم ${weekdayAr(addDays(c.date, 1))}؟`];
    case "exam":
      return [`سوّ لي خطة لاختبار ${c.exam.subject}`];
    case "exams":
      return [`سوّ لي خطة لاختبار ${c.exams[0].subject}`];
    case "week": {
      const first = c.plan.tasks.find((t) => t.priority === "high") ?? c.plan.tasks[0];
      return ["خلها أخف", ...(first.courseName ? [`ركّز أكثر على ${first.courseName}`] : [])];
    }
    case "session":
      return c.did === "done" ? ["وش الجلسة اللي بعدها؟"] : [];
    case "goal":
      return ["وش الدرجات اللي أحتاجها أوصله؟"];
  }
}

/** What is worth asking after an answer, from what it found: at most two, none asked already. */
export function followUps(actions: ToolLog, asked: string[]): string[] {
  const said = new Set(asked.map((q) => q.trim()));
  const cards = cardsOf(actions).flatMap(fromCard);
  // tools whose result has no card, or nothing worth one
  const rest = stepsOf(actions).flatMap((s) => jobOf(s.tool).next ?? []);
  return [...new Set([...cards, ...rest])].filter((q) => !said.has(q)).slice(0, 2);
}
