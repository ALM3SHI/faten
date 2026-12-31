/**
 * «وش نذاكر اليوم»: the lecture page opens with what to do, not with an empty
 * box. At most three things, in places that do not move, each with its reason:
 *   1. an exam in the next three days: what is due of it, else its weakest lecture
 *   2. today's review, from every lecture as one thing of ten minutes at most
 *   3. what a finished lecture left weak, then the lecture under way
 * So reviews never push an exam off the page, and an exam never pushes off all
 * the reviews. Without an exam that near the review comes first. (Recall and
 * spacing are what helps most: Dunlosky et al. 2013.) No data, no pick.
 */
import { courseKey } from "@/lib/courses";
import { dayKey, daysBetween, upcomingExams, whenLabel, type Exam } from "@/lib/exams";
import { cardsFromTerms, deckStats } from "@/lib/flashcards";
import { count } from "@/lib/format-date";
import type { LectureSummary } from "@/lib/tutor";
import type { Waiting } from "@/lib/review-queue";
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
  /** The lectures whose questions come after this one's. */
  then?: Waiting[];
}

/** Questions in one sitting, at two minutes each (backend: services/tutor/engine.py REVIEW_BATCH). */
export const REVIEW_BATCH = 5;
const NEAR_DAYS = 3;
const EXAM_AHEAD_DAYS = 14;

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

/** The due questions of a few lectures as one sitting: whole lectures while they fit, and always the first. */
function review(due: LectureSummary[]): StudyPick {
  const [first, ...others] = due;
  let n = Math.min(first.reviewDue, REVIEW_BATCH);
  const then: Waiting[] = [];
  for (const l of others) {
    if (n + l.reviewDue > REVIEW_BATCH) continue;
    n += l.reviewDue;
    then.push({ id: l.id, title: l.title });
  }
  const topics = (first.dueTopics ?? []).map((t) => t.title).slice(0, 2);
  const names = then.length ? [first.title, ...then.map((w) => w.title)] : topics;
  return {
    id: then.length ? "reviews" : `review:${first.id}`,
    title: then.length ? "مراجعة اليوم" : `راجع ${first.title}`,
    why: `أتقنتها وحان وقتها قبل ما تنساها${names.length ? `: ${names.join("، ")}` : ""}`,
    minutes: n * 2,
    mastered: null,
    action: `راجع (${n})`,
    href: `/tutor?lecture=${encodeURIComponent(first.id)}&review=1`,
    ...(then.length ? { then } : {}),
  };
}

export function studyToday(lectures: LectureSummary[], packs: StudyPack[], exams: Exam[], now = new Date()): StudyPick[] {
  const today = dayKey(now);
  const out: StudyPick[] = [];
  const add = (p: StudyPick | null | undefined) => {
    if (p && !out.some((x) => x.id === p.id)) out.push(p);
  };
  const recent = [...lectures].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  const exam = upcomingExams(exams, today)[0];
  const days = exam ? daysBetween(today, exam.date) : Infinity;
  const code = exam ? courseKey(exam.course_code) : "";
  const ofExam = (c: string | null | undefined, title: string) => Boolean(exam) && ((code !== "" && courseKey(c) === code) || title.includes(exam.subject));
  const why = exam ? `اختبار ${exam.subject} ${whenLabel(days)}` : "";

  const its = recent.filter((l) => ofExam(l.courseCode, l.title));
  const due = [...recent.filter((l) => l.reviewDue > 0)].sort((a, b) => Number(its.includes(b)) - Number(its.includes(a)));
  const cards = packs.flatMap((p): (StudyPick & { ofExam: boolean })[] => {
    const n = deckStats(cardsFromTerms(p.key_terms, p.reviews), today).due;
    if (n <= 0) return [];
    return [{ id: `pack:${p.id}`, title: p.title.startsWith("بطاقات") ? p.title : `بطاقات ${p.title}`, why: `${count(n, "بطاقة", "بطاقات", "بطاقتين")} وقتها اليوم`, minutes: Math.max(1, Math.round(n / 3)), mastered: null, action: "افتح البطاقات", pack: p.id, ofExam: ofExam(p.courseCode, p.title) }];
  });
  const missing: StudyPick | null =
    exam && !its.length && !packs.some((p) => ofExam(p.courseCode, p.title))
      ? { id: "upload", title: `محاضرة من ${exam.subject}`, why: `اختبارها ${whenLabel(days)}، وما عندي منها ولا ملف`, minutes: null, mastered: null, action: "ارفعها", upload: true }
      : null;

  // 1 · an exam that is nearly here
  let left = due;
  if (days <= NEAR_DAYS) {
    const mine = due.filter((l) => its.includes(l));
    if (mine.length) {
      const p = review(mine);
      add({ ...p, why: `${why}. ${p.why}` });
      left = due.filter((l) => !mine.includes(l));
    } else {
      const share = (l: LectureSummary) => (l.topics ? masteredOf(l) / l.topics : 0);
      const weakest = its.filter(open).sort((a, b) => share(a) - share(b))[0];
      add(weakest ? lesson(weakest, why) : (cards.find((c) => c.ofExam) ?? missing));
    }
  }

  // 2 · today's review
  if (left.length) add(review(left));

  // 3 · what is weak, then what is under way
  const weak = [...its, ...recent].find((l) => l.phase === "done" && (l.counts.needs_review ?? 0) > 0);
  if (weak) {
    const n = weak.counts.needs_review;
    add({ id: `weak:${weak.id}`, title: `ثبّت ${weak.title}`, why: `خلّصتها وباقي ${n === 1 ? "موضوع ما ثبت" : `${count(n, "موضوع", "مواضيع", "موضوعين")} ما ثبتت`}`, minutes: null, mastered: masteredOf(weak) / (weak.topics || 1), action: "شوف وين ضعفك", href: `/tutor?lecture=${encodeURIComponent(weak.id)}` });
  }
  const ahead = days <= EXAM_AHEAD_DAYS ? (its.find((l) => open(l) && begun(l)) ?? its.find(open)) : undefined;
  if (ahead) add(lesson(ahead, why));
  else if (days <= EXAM_AHEAD_DAYS) add(missing);
  const going = recent.find((l) => open(l) && begun(l)) ?? recent.find(open);
  if (going) add(lesson(going, begun(going) ? "بدأتها وما كملتها" : "جاهزة وما بدأتها"));
  for (const c of cards) add(c);
  return out.slice(0, 3).map((p) => {
    const { ofExam: _of, ...pick } = p as StudyPick & { ofExam?: boolean };
    return pick;
  });
}
