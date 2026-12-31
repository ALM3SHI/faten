"use client";

import { useMemo } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import Link from "next/link";
import { Upload } from "lucide-react";
import { AttendanceCard } from "@/components/attendance/attendance-card";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { getCurrentTerm } from "@/lib/academic-term";
import { absenceStatus, coursesFromSchedule, estimateSessions, type TrackedCourse } from "@/lib/attendance";
import { courseKey } from "@/lib/courses";
import { PageHeader } from "@/components/ds/layout";
import { PAGE } from "@/components/ds/page";
import { count } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";

/** The one course to watch, in a sentence. */
function Closest({ courses, term }: { courses: TrackedCourse[]; term: ReturnType<typeof getCurrentTerm> }) {
  const records = useAttendanceStore((s) => s.courses);
  const worst = courses
    .map((c) => ({ c, st: absenceStatus(records[c.code]?.entries ?? [], records[c.code]?.totalOverride ?? estimateSessions(c, term)) }))
    .filter((x) => x.st.maxUnexcused > 0)
    .sort((a, b) => a.st.remaining - b.st.remaining || b.st.unexcused - a.st.unexcused)[0];
  if (!worst || worst.st.unexcused === 0) return <>ما عليك غياب بدون عذر في أي مادة.</>;
  if (worst.st.level === "deprived") return <>تجاوزت حد الغياب في {worst.c.name}. راجع الكلية الحين.</>;
  if (worst.st.remaining === 0) return <>انتبه لمادة {worst.c.name}: أي غياب جديد بدون عذر يعني حرمان.</>;
  return <>أقرب مادة للحد {worst.c.name}، باقي لك فيها {count(worst.st.remaining, "غياب واحد", "غيابات", "غيابين").replace("1 غياب واحد", "غياب واحد")}.</>;
}

export default function AttendancePage() {
  const mounted = useHydrated();

  const schedule = useScheduleStore((s) => s.schedule);
  const currentCourses = useTranscriptStore((s) => s.currentCourses);

  const term = useMemo(() => getCurrentTerm(new Date()), []);

  const courses: TrackedCourse[] = useMemo(() => {
    const fromSchedule = coursesFromSchedule(schedule);
    const known = new Set(fromSchedule.map((c) => courseKey(c.code)));
    // Registered courses missing from the timetable still get a card.
    const extra = (currentCourses ?? [])
      .filter((c) => c.code && !known.has(courseKey(c.code)))
      .map((c) => ({ code: c.code, name: c.nameAr || c.name || c.code, sessionsPerWeek: 0, weekdays: [] }));
    // the one closest to its limit first, as things stood when the page opened: a card does not jump while it is used
    const records = useAttendanceStore.getState().courses;
    const left = (c: TrackedCourse) => {
      const st = absenceStatus(records[c.code]?.entries ?? [], records[c.code]?.totalOverride ?? estimateSessions(c, term));
      return st.level === "deprived" ? -1 : st.maxUnexcused > 0 ? st.remaining : 99;
    };
    return [...fromSchedule, ...extra].sort((a, b) => left(a) - left(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `mounted`: the records are read from the device after it
  }, [schedule, currentCourses, term, mounted]);

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink" dir="rtl">
      <Navbar />
      <main className={cn(PAGE, "space-y-6")}>
        <div className="space-y-4">
          <SectionTabs />
          <div>
            <PageHeader title="الغياب" />
            <p className="mt-1 max-w-2xl text-body text-ink">{mounted && courses.length > 0 && <><Closest courses={courses} term={term} /> </>}<span className="text-ink-muted">كل فانوس غياب باقي لك.</span></p>
          </div>
        </div>

        {/* The rule in one line; the full text opens on demand. */}
        <details className="group rounded-card border border-line bg-surface text-small">
          <summary className="flex items-center justify-between gap-3 cursor-pointer list-none px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
            <span>
              حد الحرمان: <span className="text-danger-ink">15% بدون عذر</span> أو{" "}
              <span className="text-warning-ink">25% بالمجموع</span>
            </span>
            <span className="text-caption text-info-ink shrink-0 group-open:hidden">التفاصيل</span>
            <span className="text-caption text-info-ink shrink-0 hidden group-open:inline">إخفاء</span>
          </summary>
          <div className="px-4 pb-4 leading-7 space-y-1">
          <p>
            <span className="font-bold">حسب لائحة الدراسة والاختبارات (القاعدة التنفيذية للمادة 14):</span>{" "}
            يُحرم الطالب من دخول الاختبار النهائي إذا زاد غيابه <b>بدون عذر عن 15%</b>، أو زاد مجموع غيابه{" "}
            <b>بعذر عن 25%</b> من محاضرات المقرر، ويُرصد له تقدير محروم (DN).
          </p>
          <p className="text-caption text-ink-muted">
            الأرقام هنا تقديرية من جدولك؛ المرجع الرسمي هو سجل الحضور عند أستاذ المقرر.
          </p>
          </div>
        </details>

        {!mounted ? null : courses.length === 0 ? (
          <Card className="border border-line bg-surface shadow-card border-dashed border-line-strong rounded-card p-10 text-center flex flex-col items-center gap-4">
            <Upload className="w-10 h-10 text-info-ink" />
            <div>
              <h2 className="text-heading font-bold mb-1">ارفع جدولك أولاً</h2>
              <p className="text-ink-muted text-small max-w-sm">
                نحسب عدد محاضرات كل مقرر في الفصل من جدولك الدراسي، بعدها تقدر تسجّل غيابك.
              </p>
            </div>
            <Link href="/schedule">
              <Button className="rounded-control bg-brand hover:bg-brand-hover text-on-brand">رفع الجدول</Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {courses.map((c) => (
              <AttendanceCard key={c.code} course={c} estimated={estimateSessions(c, term)} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
