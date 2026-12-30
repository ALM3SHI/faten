/**
 * The kind of subject a course is, read from its name and code. Each kind has
 * a place of its own in the site's world (public/look/subjects-*.webp), so a
 * course is recognised at a glance. Order matters: the first match wins.
 */
export const SUBJECTS = ["programming", "algorithms", "ai", "databases", "networks", "security", "math", "science", "humanities"] as const;
export type Subject = (typeof SUBJECTS)[number];

const RULES: [Subject, RegExp][] = [
  ["security", /أمن|حماية|تشفير|اختراق|جنائي|security|crypt|forensic/i],
  ["databases", /قواعد البيانات|قاعدة بيانات|مستودعات|database|warehous/i],
  ["algorithms", /خوارزم|هياكل البيانات|تراكيب البيانات|تراكيب متقطعة|أوتوماتا|مترجمات|algorithm|data struct|discrete|automata|compiler/i],
  ["networks", /شبك|اتصالات|موزعة|سحابي|إنترنت|network|communication|cloud|distributed/i],
  ["ai", /ذكاء|تعلم الآلة|تعلّم الآلة|تعلم عميق|رؤية حاسوبية|معالجة اللغات|تنقيب|علم البيانات|روبوت|intelligence|machine learning|deep learning|vision|data (science|mining)|robot/i],
  ["math", /تفاضل|تكامل|جبر|رياضيات|إحصاء|احصاء|احتمالات|هندسة تحليلية|معادلات|calculus|algebra|math|statistic|probab/i],
  ["science", /فيزياء|كيمياء|أحياء|احياء|حيوي|فلك|جيولوجيا|طب|تشريح|دوائر|إلكترونيات|physic|chemi|biolog|circuit|electronic/i],
  ["programming", /برمج|حاسب|حوسبة|تشغيل|ويب|تطبيقات|ألعاب|معمارية|تقنية|معلومات|program|software|operating|web|comput|mobile/i],
];

export function subjectOf(name: string, code = ""): Subject {
  const text = `${name} ${code}`;
  for (const [subject, words] of RULES) if (words.test(text)) return subject;
  if (/^(MATH|STAT)/i.test(code)) return "math";
  if (/^(PHYS|CHEM|BIO)/i.test(code)) return "science";
  if (/^(CS|IS|IT|SE|CE)\s?\d/i.test(code)) return "programming";
  return "humanities";
}
