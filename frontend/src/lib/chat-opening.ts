/**
 * How the chat opens: with the student's day, and with what is worth asking
 * now, from the same facts فطن himself speaks from (lib/companion.ts). Nothing
 * is guessed, and no model is asked.
 */
import { thoughts, type Hint, type Situation } from "@/lib/companion";

const name = (id: string) => id.slice(id.indexOf(":") + 1);

/** The question a thought of his leads to; none for one that is only to be told. */
function questionOf(h: Hint, s: Situation): string | null {
  if (h.id.startsWith("exam-now:") || h.id.startsWith("exam-week:")) return `سوّ لي خطة لاختبار ${name(h.id)}`;
  if (h.id.startsWith("absence:")) return `وش أسوي في غياب ${s.absence?.name}؟`;
  if (h.id.startsWith("attended:") && s.ended) return `سجّل غيابي اليوم في ${s.ended.name}`;
  if (h.id === "missed") return "فاتتني جلسات، رتّب لي باقي أسبوعي";
  if (h.id === "no-plan") return "سوّ لي خطة مذاكرة لهذا الأسبوع";
  if (h.id === "no-exams") return "أبي أسجّل موعد اختبار";
  return null;
}

const SHOWN = 3;

/** At most three: what presses first, then what anyone asks. Only what he can answer from what he has. */
export function openers(s: Situation): string[] {
  if (!s.ready || (!s.hasRecord && !s.hasSchedule)) return [];
  const out = thoughts(s).map((h) => questionOf(h, s)).filter((q): q is string => q !== null);
  if (s.hasSchedule) out.push("وش عندي بكرة؟", "كم باقي لي غياب قبل الحرمان؟");
  if (s.hasRecord) out.push("أي مادة ترفع معدلي أكثر؟", "حلّل سجلي ووش أركّز عليه");
  return [...new Set(out)].slice(0, SHOWN);
}
