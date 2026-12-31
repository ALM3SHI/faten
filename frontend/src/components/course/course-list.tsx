"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { buttonClass } from "@/components/ds/button";
import { PageHeader } from "@/components/ds/layout";
import { EmptyState } from "@/components/ds/states";
import { List, ListRow, Pill } from "@/components/ds/surface";
import { PageIcon } from "@/components/look/page-icon";
import { SectionTabs } from "@/components/section-tabs";
import { courseHref, courseKey, examsOf } from "@/lib/courses";
import { dayKey, daysBetween, upcomingExams, whenLabel } from "@/lib/exams";
import { lectureWhen, nextLecture } from "@/lib/today";
import { useClock } from "@/lib/use-now";
import { useCourses } from "@/lib/use-courses";
import { useExamsStore } from "@/store/examsStore";
import { count } from "@/lib/format-date";
import { SubjectCover } from "@/components/course/subject-cover";

export function CourseList() {
  const courses = useCourses();
  const exams = useExamsStore((s) => s.exams);
  const absences = useAttendanceRows();
  const now = useClock();
  const today = dayKey(now);
  const current = courses.filter((c) => c.current);
  const taken = courses.filter((c) => !c.current);

  return (
    <div className="space-y-6">
      <SectionTabs />
      <PageHeader title="موادي" text="كل شي عن المادة في صفحة وحدة." />
      {current.length === 0 ? (
        <EmptyState
          mood="listen"
          title="ما عندنا مواد لهذا الفصل"
          text="أضف جدولك مرة وحدة، وتطلع موادك هنا."
          action={
            <span className="flex flex-wrap justify-center gap-2">
              <Link href="/schedule" prefetch={false} className={buttonClass({ variant: "primary" })}>أضف جدولك</Link>
              <Link href="/transcript" prefetch={false} className={buttonClass()}>عندي سجل أكاديمي</Link>
            </span>
          }
        />
      ) : (
        <ul aria-label="مواد هذا الفصل" className="grid gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {current.map((c) => {
            const exam = upcomingExams(examsOf(c, exams), today)[0];
            const next = nextLecture(c.slots, now);
            const st = absences.find((r) => courseKey(r.code) === c.key)?.st;
            const flag = st && st.level !== "safe" ? (
                    <Pill tone={st.level === "warning" ? "warning" : "danger"}>{st.level === "deprived" ? "تجاوزت حد الغياب" : st.remaining === 0 ? "آخر حد للغياب" : `باقي لك ${st.remaining === 1 ? "غياب واحد" : count(st.remaining, "غياب", "غيابات", "غيابين")}`}</Pill>
                  ) : exam ? (
                    <Pill tone="info">اختبار {whenLabel(daysBetween(today, exam.date))}</Pill>
                  ) : null;
            return (
              <li key={c.key}>
                <Link
                  href={courseHref(c.key)}
                  prefetch={false}
                  className="card-key group flex h-full overflow-hidden sm:flex-col rounded-card border border-line bg-surface focus-ring"
                >
                  <SubjectCover name={c.name} code={c.code} className="w-36 shrink-0 sm:aspect-video sm:w-full" />
                  <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4 sm:justify-start">
                    <span className="text-subheading font-bold text-ink">{c.name}</span>
                    <span className="text-small text-ink-muted">{next ? `المحاضرة الجاية: ${lectureWhen(next, now)}` : c.code}</span>
                    {flag && <span className="mt-1">{flag}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/community" prefetch={false} className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 motion-fast transition-colors hover:border-line-strong focus-ring">
        <PageIcon href="/community" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">تقييمات المواد</span>
          <span className="block text-small text-ink-muted">وش قالوا عنها اللي درسوها قبلك</span>
        </span>
        <ChevronLeft className="size-4 shrink-0 text-ink-muted" aria-hidden />
      </Link>
      {taken.length > 0 && (
        <details className="rounded-card border border-line p-4">
          <summary className="cursor-pointer font-bold text-small">مواد خلّصتها ({taken.length})</summary>
          <List className="mt-3">
            {taken.map((c) => (
              <ListRow key={c.key} href={courseHref(c.key)} title={c.name} detail={c.code} trailing={c.grade && <span dir="ltr" className="font-bold">{c.grade}</span>} />
            ))}
          </List>
        </details>
      )}
    </div>
  );
}
