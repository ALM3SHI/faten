"use client";

/**
 * One uploaded file in a list: a guided lecture with its mastery, or a
 * quick review with its cards due. Used by «ذاكر محاضرة» and by a course's
 * own page, so a file looks and works the same in both.
 */

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { CourseSelect } from "@/components/course/course-select";
import { Button } from "@/components/ds/button";
import { dayKey } from "@/lib/exams";
import { cardsFromTerms, deckStats } from "@/lib/flashcards";
import { pct, type LectureSummary } from "@/lib/tutor";
import type { StudyPack } from "@/store/studyStore";
import { count } from "@/lib/format-date";

/** "3 بطاقات للمراجعة" for the pack list. */
function dueLabel(pack: StudyPack): string | null {
  const cards = cardsFromTerms(pack.key_terms, pack.reviews);
  const n = deckStats(cards, dayKey(new Date())).due;
  if (!cards.length || !n) return null;
  return n === 1 ? "بطاقة للمراجعة" : n === 2 ? "بطاقتان للمراجعة" : `${count(n, "بطاقة", "بطاقات")} للمراجعة`;
}

const ROW = "flex items-center gap-3 p-4 rounded-card border border-line bg-surface";

export function LectureRow({ lecture: l, onCourse, onDelete }: { lecture: LectureSummary; onCourse: (code: string | null) => void; onDelete?: () => void }) {
  const router = useRouter();
  const mastered = (l.counts.mastered ?? 0) + (l.counts.review_due ?? 0);
  const share = l.topics ? mastered / l.topics : 0;
  return (
    <li className={ROW}>
      <div className="flex-1 min-w-0 space-y-2">
        <Button variant="bare" type="button" onClick={() => router.push(`/tutor?lecture=${encodeURIComponent(l.id)}`)} className="block w-full text-right">
          <span className="flex items-center gap-2">
            <span className="font-bold truncate" dir="auto">{l.title}</span>
            <span className="shrink-0 text-caption font-bold px-2 py-0.5 rounded-full bg-surface-sunken">درس</span>
          </span>
          <span className="block text-caption text-ink-muted truncate mt-0.5">
            {count(l.topics, "موضوع", "موضوعات", "موضوعين")} · {count(l.pageCount, "صفحة", "صفحات", "صفحتين")}
            {l.finalScore !== null && l.finalScore !== undefined ? ` · الاختبار الشامل ${pct(l.finalScore)}` : ""}
          </span>
          <span className="flex items-center gap-2 mt-2">
            <span className="flex-1 h-1.5 rounded-full bg-surface-sunken overflow-hidden" aria-hidden>
              <span className="block h-full bg-success-ink" style={{ width: `${Math.round(share * 100)}%` }} />
            </span>
            <span className="text-caption text-ink-muted whitespace-nowrap">{mastered}/{l.topics} متقن</span>
          </span>
        </Button>
        <CourseSelect value={l.courseCode} onChange={onCourse} label={`مادة ${l.title}`} />
      </div>
      {onDelete && (
        <Button variant="bare" type="button" onClick={onDelete} className="p-2 rounded-control text-ink-muted hover:text-danger-ink" aria-label={`حذف ${l.title}`}>
          <Trash2 className="w-4 h-4" aria-hidden />
        </Button>
      )}
    </li>
  );
}

export function PackRow({ pack: p, course, onOpen, onCourse, onDelete }: { pack: StudyPack; course: string | null | undefined; onOpen: () => void; onCourse: (code: string | null) => void; onDelete?: () => void }) {
  return (
    <li className={ROW}>
      <div className="flex-1 min-w-0 space-y-2">
        <Button variant="bare" type="button" onClick={onOpen} className="block w-full text-right">
          <span className="flex items-center gap-2">
            <span className="font-bold truncate" dir="auto">{p.title}</span>
            {/* Cards saved from a lesson come without a quiz: label them as cards. */}
            <span className="shrink-0 text-caption font-bold px-2 py-0.5 rounded-full bg-info-soft text-info-ink">
              {p.quiz.length > 0 ? "مراجعة سريعة" : "بطاقات"}
            </span>
          </span>
          <span className="block text-caption text-ink-muted truncate mt-0.5">
            {[p.quiz.length > 0 ? count(p.quiz.length, "سؤال", "أسئلة", "سؤالين") : null, new Date(p.createdAt).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn")]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {dueLabel(p) && <span className="block text-caption font-bold text-info-ink mt-0.5">{dueLabel(p)}</span>}
        </Button>
        <CourseSelect value={course} onChange={onCourse} label={`مادة ${p.title}`} />
      </div>
      {onDelete && (
        <Button variant="bare" type="button" onClick={onDelete} className="p-2 rounded-control text-ink-muted hover:text-danger-ink" aria-label="حذف">
          <Trash2 className="w-4 h-4" aria-hidden />
        </Button>
      )}
    </li>
  );
}
