/**
 * «وين أسجّل غيابي؟»: a student who wants to do something on the site is taken
 * to the button, not told about it. This knows what can be done here and where;
 * a question it is not sure of goes to the chat, which can answer anything.
 */
import { normalize } from "@/lib/commands";
import { shownAt } from "@/lib/companion";

export interface Way {
  path: string;
  /** What to point at when they get there (data-fennec), if anything. */
  at: string | null;
}

/** Asking for an answer, not for a place: the chat's. */
const ANSWER = /(^| )(كم|متي|ليش|لماذا|هل|وش يصير|وش رايك|اشرح|لخص|احسب|من هو|مين|ينفع|يصير)( |$)/;
const WHERE = /(^| )(وين|فين|كيف|من وين|ابي|ابغي|ابغا|ودي|بغيت|افتح|روح|ودني|وريني|ورني|خذني)( |$)/;

/** Words that name a thing one does here, and where it is done. The first that fits is taken. */
const WAYS: [RegExp, string][] = [
  [/(غبت|غياب|غيابي|حضور|حرمان)/, "/attendance"],
  [/(سجلي|كشف|السجل|ترانسكربت|transcript)/, "/transcript"],
  [/(جدولي|الجدول|محاضراتي)/, "/schedule"],
  [/(قاعه|القاعه|خريطه|الخريطه|مبني|معمل|مكتب الدكتور)/, "/locations"],
  [/(خطه|اسبوع|اسبوعي|وقتي|ارتب وقتي|انظم وقتي)/, "/time"],
  [/(محاضره|ملف|سلايد|شرايح|pdf|ملخص|بطاقات|اذاكر|ذاكر)/, "/study"],
  [/(اختبار|اختباري|امتحان|ميد|فاينل|كويز)/, "/exams"],
  [/(معدل|معدلي|درجات|درجاتي|gpa)/, "/gpa"],
  [/(تخرج|اتخرج|اسجل مواد|تسجيل المواد|المرشد|تخصص)/, "/advisor"],
  [/(مؤقت|موقت|تركيز|بومودورو)/, "/pomodoro"],
  [/(تقييم|تقييمات|اراء)/, "/community"],
  [/(حسابي|اعدادات|الاعدادات|بياناتي|اشعارات|الاشعارات|ملفي الشخصي)/, "/profile"],
];

/** Where the thing asked for is done, or null when it is a question to answer. */
export function wayFor(asked: string, hasPlan = false): Way | null {
  const q = normalize(asked).replace(/[؟?!.،,]/g, " ").replace(/\s+/g, " ").trim();
  if (!q) return null;
  const words = q.split(" ").length;
  // a place is asked for by «وين/كيف…», or just named
  if (!(WHERE.test(q) && !ANSWER.test(q)) && !(words <= 3 && !ANSWER.test(q))) return null;
  for (const [has, path] of WAYS) if (has.test(q)) return { path, at: shownAt(path, hasPlan) };
  return null;
}
