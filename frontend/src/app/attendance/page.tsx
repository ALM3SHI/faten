"use client";

import { useMemo } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import Link from "next/link";
import { CalendarX2, Upload } from "lucide-react";
import { AttendanceCard } from "@/components/attendance/attendance-card";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { getCurrentTerm } from "@/lib/academic-term";
import { coursesFromSchedule, estimateSessions, type TrackedCourse } from "@/lib/attendance";
import { courseKey } from "@/lib/courses";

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
    return [...fromSchedule, ...extra];
  }, [schedule, currentCourses]);

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink pb-28" dir="rtl">
      <Navbar />
      <main className="container mx-auto pt-24 px-4 max-w-5xl">
        <SectionTabs className="mb-6" />
        <div className="flex items-center gap-4 mb-6">
          <div>
            <h1 className="text-heading md:text-title font-bold flex items-center gap-3">
              <CalendarX2 className="w-7 h-7 text-info-ink" />
              الغياب
            </h1>
            <p className="text-ink-muted text-small">سجّل غيابك أولاً بأول، ونبّهك قبل ما توصل للحرمان.</p>
          </div>
        </div>

        {/* The rule in one line; the full text opens on demand. */}
        <details className="group border border-line bg-surface shadow-card rounded-card mb-6 text-small">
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
          <div className="grid gap-4 md:grid-cols-2">
            {courses.map((c) => (
              <AttendanceCard key={c.code} course={c} estimated={estimateSessions(c, term)} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
