"use client";

import Link from "next/link";
import { SectionHeader } from "@/components/ds/layout";
import { Card } from "@/components/ds/surface";
import { courseKey, creditsLabel, type Course } from "@/lib/courses";
import { gradePoints } from "@/lib/grade-scale";
import { afterTerm } from "@/lib/reach";
import { DEFAULT_COURSE_CREDITS } from "@/lib/transcript-utils";
import { useStanding } from "@/lib/use-graduation";
import { useTranscriptStore } from "@/store/transcriptStore";

/** What this course can do to the GPA. */
export function CourseGpa({ course }: { course: Course }) {
  const { standing } = useStanding();
  const gpa = standing.gpa;
  const registered = useTranscriptStore((s) => s.currentCourses);
  const credits = course.credits ?? DEFAULT_COURSE_CREDITS;
  const rows = ["A+", "B+", "C+"].flatMap((g) => {
    if (!(standing.graded > 0)) return [];
    // the same sum as «محاكي المعدل»: the term's other courses change nothing until they are graded
    const others = registered.filter((c) => courseKey(c.code) !== course.key).map((c) => ({ code: c.code, credits: c.creditHours || DEFAULT_COURSE_CREDITS, points: null }));
    return [{ g, after: afterTerm(standing, [...others, { code: course.code, credits, points: gradePoints(g) ?? 0 }]).gpa }];
  });
  // Retaking a course follows other rules, so no numbers we can't stand behind.
  if (rows.length === 0 || course.grade) return course.grade ? <p className="px-1 text-small text-ink-muted">أخذتها قبل بتقدير <b dir="ltr">{course.grade}</b>.</p> : null;
  return (
    <Card as="section" aria-label="أثرها على معدلك" className="space-y-3">
      <SectionHeader title="أثرها على معدلك" action={<Link href="/gpa" prefetch={false} className="font-bold text-info-ink hover:underline">جرّب كل موادك</Link>} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        {rows.map(({ g, after }) => (
          <div key={g} className="rounded-control bg-surface-sunken px-2 py-3">
            <dt className="text-caption text-ink-muted">لو جبت <span dir="ltr">{g}</span></dt>
            <dd className="nums text-subheading font-bold">{after.toFixed(2)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-ink-muted">
        معدلك الحين <span className="nums">{gpa.toFixed(2)}</span>، والمادة {creditsLabel(credits)}{course.credits ? "" : " (تقدير)"}.
      </p>
    </Card>
  );
}
