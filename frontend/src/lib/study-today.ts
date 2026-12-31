/**
 * «وش نذاكر اليوم»: the lecture page opens with what to do, not with an empty
 * box. From what the student has (mastery and reviews the tutor keeps, cards
 * due, the next exam) it picks at most three things, the most pressing first,
 * each with the reason it was picked. Nothing is guessed: no data, no pick.
 */
import { courseKey } from "@/lib/courses";
import { dayKey, daysBetween, upcomingExams, whenLabel, type Exam } from "@/lib/exams";
import { cardsFromTerms, deckStats } from "@/lib/flashcards";
import { count } from "@/lib/format-date";
import type { LectureSummary } from "@/lib/tutor";
import type { StudyPack } from "@/store/studyStore";

export interface StudyPick {
  id: string;
  title: string;
  why: string;
  /** Minutes left in it, by the lecture's own estimate. */
  minutes: number | null;
  /** 0 to 1: how much of it is mastered. */
  mastered: number | null;
  action: string;
  href?: string;
  pack?: string;
  /** An exam with no lecture for it: the file is what is missing. */
  upload?: boolean;
}

const masteredOf = (l: LectureSummary) => (l.counts.mastered ?? 0) + (l.counts.review_due ?? 0);
const open = (l: LectureSummary) => l.phase !== "done" && (l.topics === 0 || masteredOf(l) < l.topics || l.finalScore === null);
const begun = (l: LectureSummary) => l.phase !== "overview";

function lesson(l: LectureSummary, why: string): StudyPick {
  const share = l.topics ? masteredOf(l) / l.topics : 0;
  const left = Math.round((l.estMinutes * (1 - share)) / 5) * 5;
  return {
    id: `lecture:${l.id}`,
    title: l.title,
    why,
    minutes: left > 0 ? left : null,
    mastered: share,
    action: l.phase === "final_ready" || l.phase === "final" ? "للاختبار الشامل" : begun(l) ? "كمّل من وين وقفت" : "ابدأ الدرس",
    href: `/tutor?lecture=${encodeURIComponent(l.id)}`,
  };
}

export function studyToday(lectures: LectureSummary[], packs: StudyPack[], exams: Exam[], now = new Date()): StudyPick[] {
  const today = dayKey(now);
  const out: StudyPick[] = [];
  const add = (p: StudyPick) => {
    if (!out.some((x) => x.id === p.id)) out.push(p);
  };
  const recent = [...lectures].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  const exam = upcomingExams(exams, today)[0];
  const when = exam ? whenLabel(daysBetween(today, exam.date)) : "";
  const code = exam ? courseKey(exam.course_code) : "";
  const ofExam = (c: string | null | undefined, title: string) => Boolean(exam) && ((code !== "" && courseKey(c) === code) || title.includes(exam.subject));

  // what is about to be forgotten, first: it is short, and it is due today
  for (const l of [...recent].sort((a, b) => Number(ofExam(b.courseCode, b.title)) - Number(ofExam(a.courseCode, a.title)))) {
    if (l.reviewDue <= 0) continue;
    const names = (l.dueTopics ?? []).map((t) => t.title).slice(0, 2).join("، ");
    add({ id: `review:${l.id}`, title: `راجع ${l.title}`, why: `أتقنتها وحان وقتها قبل ما تنساها${names ? `: ${names}` : ""}`, minutes: l.reviewDue * 2, mastered: null, action: `راجع (${l.reviewDue})`, href: `/tutor?lecture=${encodeURIComponent(l.id)}&review=1` });
  }
  if (exam) {
    const its = recent.filter((l) => ofExam(l.courseCode, l.title));
    const next = its.find((l) => open(l) && begun(l)) ?? its.find(open);
    if (next) add(lesson(next, `اختبار ${exam.subject} ${when}`));
    else if (!its.length && !packs.some((p) => ofExam(p.courseCode, p.title))) add({ id: "upload", title: `محاضرة من ${exam.subject}`, why: `اختبارها ${when}، وما عندي منها ولا ملف`, minutes: null, mastered: null, action: "ارفعها", upload: true });
  }
  const going = recent.find((l) => open(l) && begun(l)) ?? recent.find(open);
  if (going) add(lesson(going, begun(going) ? "بدأتها وما كملتها" : "جاهزة وما بدأتها"));
  for (const p of packs) {
    const due = deckStats(cardsFromTerms(p.key_terms, p.reviews), today).due;
    if (due > 0) add({ id: `pack:${p.id}`, title: p.title.startsWith("بطاقات") ? p.title : `بطاقات ${p.title}`, why: `${count(due, "بطاقة", "بطاقات", "بطاقتين")} وقتها اليوم`, minutes: Math.max(1, Math.round(due / 3)), mastered: null, action: "افتح البطاقات", pack: p.id });
  }
  return out.slice(0, 3);
}
