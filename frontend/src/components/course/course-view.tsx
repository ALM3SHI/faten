"use client";

/**
 * One course with everything the student has on it: exams, lectures, study
 * sessions, absences, lecture times and what its grade does to the GPA.
 * Nothing is entered twice — each block reads (and writes) the same store
 * as the page it comes from.
 */

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, MessageSquare, Plus, Star } from "lucide-react";
import { AttendanceCard } from "@/components/attendance/attendance-card";
import { CourseLectures } from "@/components/course/course-lectures";
import { Button, buttonClass } from "@/components/ds/button";
import { PageHeader, SectionHeader } from "@/components/ds/layout";
import { EmptyState } from "@/components/ds/states";
import { Card, List, ListRow, Pill } from "@/components/ds/surface";
import { formatExamDate } from "@/components/exams/exam-card";
import { StartButton } from "@/components/plan/start-button";
import { SectionTabs } from "@/components/section-tabs";
import { RoomLink } from "@/components/time/parts";
import { AR_WEEKDAYS, getCurrentTerm, weekdayIndex } from "@/lib/academic-term";
import { buildAgenda, formatClock, formatMinutes, weekDates } from "@/lib/agenda";
import { coursesFromSchedule, estimateSessions } from "@/lib/attendance";
import { courseKey, creditsLabel, examsOf, findCourse, gpaAfter, tasksOf, type Course } from "@/lib/courses";
import { EXAM_TYPE_LABELS, dayKey, daysBetween, upcomingExams, weekdayAr, whenLabel } from "@/lib/exams";
import { loadSync } from "@/lib/firebase/lazy";
import { gradePoints } from "@/lib/grade-scale";
import { lectureWhen, nextLecture } from "@/lib/today";
import { DEFAULT_COURSE_CREDITS } from "@/lib/transcript-utils";
import { useCourses } from "@/lib/use-courses";
import { useLatch } from "@/lib/use-latch";
import { useAgendaInput } from "@/lib/use-study-plan";
import { useExamsStore } from "@/store/examsStore";
import { taskKey, usePlanStore } from "@/store/planStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { SubjectCover } from "@/components/course/subject-cover";

const ExamFormDialog = dynamic(() => import("@/components/exams/exam-form").then((m) => m.ExamFormDialog), { ssr: false });

const DATED_LABEL: Record<string, string> = { exam: "اختبار", quiz: "كويز", assignment: "تسليم", project: "مشروع" };

export function CourseView({ code }: { code: string }) {
  const course = findCourse(useCourses(), code);
  const now = useMemo(() => new Date(), []);

  // Pick up exams the agent added since sign-in, as /exams does.
  useEffect(() => {
    loadSync().then((m) => m.refreshExams()).catch((err) => console.warn("[course] exams refresh failed:", err));
  }, []);

  if (!course) {
    return (
      <div className="space-y-6">
        <SectionTabs />
        <EmptyState
          mood="think"
          title="ما لقينا هذه المادة"
          text="ممكن تغيّر جدولك أو سجلك من آخر مرة."
          action={<Link href="/course" prefetch={false} className={buttonClass({ variant: "primary" })}>كل موادي</Link>}
        />
      </div>
    );
  }

  const next = nextLecture(course.slots, now);
  const facts = [
    // isolated, or «CS3302 · 3 ساعات» reads as «3 · CS3302 ساعات»
    course.code !== course.name ? `\u2068${course.code}\u2069` : null,
    course.credits ? creditsLabel(course.credits) : null,
    next ? `المحاضرة الجاية ${lectureWhen(next, now)}${next.slot.room ? `، قاعة ${next.slot.room}` : ""}` : null,
    !course.current && course.grade ? `تقديرك ${course.grade}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <SectionTabs leaf={course.name} />
      <SubjectCover name={course.name} code={course.code} className="h-40 rounded-card sm:h-52" />
      <PageHeader
        title={course.name}
        text={facts.join(" · ")}
        action={
          <Link href={`/study?course=${encodeURIComponent(course.key)}`} prefetch={false} className={buttonClass({ variant: "primary" })}>
            <BookOpenCheck aria-hidden /> ذاكر محاضرة
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          {course.current && <CourseExams course={course} today={dayKey(now)} />}
          <CourseLectures course={course} />
          {course.current && <CourseSessions course={course} now={now} />}
        </div>
        <div className="min-w-0 space-y-6">
          {course.current && <CourseAbsence course={course} now={now} />}
          {course.slots.length > 0 && <CourseTimes course={course} />}
          {course.current && <CourseGpa course={course} />}
          <List aria-label="أكثر عن المادة">
            <ListRow
              href={`/chat?query=${encodeURIComponent(`كيف أذاكر مادة ${course.name}؟`)}`}
              leading={<MessageSquare className="size-5" aria-hidden />}
              title="اسأل فطن"
              detail={`كيف أذاكر مادة ${course.name}؟`}
            />
            <ListRow
              href={`/community?course=${encodeURIComponent(course.key)}`}
              leading={<Star className="size-5" aria-hidden />}
              title="تقييمات المادة"
              detail="وش قالوا عنها الطلاب"
            />
          </List>
        </div>
      </div>
    </div>
  );
}

/** Exams ahead, and the deadlines the student put on their week. */
function CourseExams({ course, today }: { course: Course; today: string }) {
  const exams = useExamsStore((s) => s.exams);
  const addExam = useExamsStore((s) => s.addExam);
  const plan = usePlanStore((s) => s.plan);
  const [adding, setAdding] = useState(false);
  const formMounted = useLatch(adding);
  const ahead = upcomingExams(examsOf(course, exams), today);
  const dated = tasksOf(course, plan?.tasks ?? []).dated.filter((t) => t.targetDate! >= today).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!));

  return (
    <section aria-label="الاختبارات" className="space-y-3">
      <SectionHeader
        title="الاختبارات"
        action={
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> أضف اختبار
          </Button>
        }
      />
      {ahead.length + dated.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong px-4 py-5 text-small text-ink-muted">ما سجّلت اختبار لهذه المادة. أضف موعده ونحسب لك كم باقي ونوزّع المراجعة قبله.</p>
      ) : (
        <List>
          {ahead.map((e) => {
            const days = daysBetween(today, e.date);
            return (
              <ListRow
                key={e.id}
                href="/exams"
                title={EXAM_TYPE_LABELS[e.exam_type]}
                detail={[`${weekdayAr(e.date)} ${formatExamDate(e.date)}`, e.time ? formatClock(e.time) : null, e.location].filter(Boolean).join("، ")}
                trailing={<Pill tone={days <= 3 ? "danger" : "warning"}>{whenLabel(days)}</Pill>}
              />
            );
          })}
          {dated.map((t) => (
            <ListRow
              key={taskKey(t)}
              href="/time"
              title={t.title}
              detail={`${DATED_LABEL[t.taskType ?? ""] ?? "موعد"}، ${weekdayAr(t.targetDate!)} ${formatExamDate(t.targetDate!)}`}
              trailing={<Pill>{whenLabel(daysBetween(today, t.targetDate!))}</Pill>}
            />
          ))}
        </List>
      )}
      {formMounted && <ExamFormDialog open={adding} onOpenChange={setAdding} initial={null} others={exams} course={course.code} onSave={addExam} />}
    </section>
  );
}

/** This week's study for the course: weekly sessions and reviews before its exam, from the plan in «وقتي». */
function CourseSessions({ course, now }: { course: Course; now: Date }) {
  const input = useAgendaInput();
  const days = useMemo(() => weekDates(now), [now]);
  const sessions = days.flatMap((d) =>
    buildAgenda(d, input).flatMap((it) => (it.kind === "task" && !it.task.targetDate && courseKey(it.task.courseCode) === course.key ? [it] : [])),
  );
  if (input.tasks.length === 0 && sessions.length === 0) return null;
  return (
    <section aria-label="جلسات المذاكرة" className="space-y-3">
      <SectionHeader title="جلساتها هذا الأسبوع" action={<Link href="/time" prefetch={false} className="font-bold text-info-ink hover:underline">خطة الأسبوع</Link>} />
      {sessions.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong px-4 py-5 text-small text-ink-muted">خطتك هذا الأسبوع ما فيها جلسة لهذه المادة.</p>
      ) : (
        <List>
          {sessions.map(({ task, key, done, start }) => (
            <ListRow
              key={key}
              title={task.title}
              detail={`${task.suggestedDay} ${formatMinutes(start)}، ${task.durationMinutes} دقيقة`}
              trailing={done ? <Pill tone="success">خلّصتها</Pill> : <StartButton size="sm" task={task} sessionKey={key} aria-label={`ابدأ ${task.title}`} />}
            />
          ))}
        </List>
      )}
    </section>
  );
}

function CourseAbsence({ course, now }: { course: Course; now: Date }) {
  const tracked = coursesFromSchedule(course.slots)[0] ?? { code: course.code, name: course.name, sessionsPerWeek: 0, weekdays: [] };
  return <AttendanceCard titled={false} course={tracked} estimated={estimateSessions(tracked, getCurrentTerm(now))} />;
}

function CourseTimes({ course }: { course: Course }) {
  const slots = [...course.slots].sort((a, b) => weekdayIndex(String(a.day)) - weekdayIndex(String(b.day)) || a.start_time.localeCompare(b.start_time));
  return (
    <section aria-label="أوقات المحاضرات" className="space-y-3">
      <SectionHeader title="أوقات المحاضرات" />
      <List>
        {slots.map((s) => (
          <ListRow
            key={`${s.day}-${s.start_time}-${s.type}`}
            title={`${AR_WEEKDAYS[weekdayIndex(String(s.day))] ?? s.day} ${formatClock(s.start_time)}`}
            detail={[`حتى ${formatClock(s.end_time)}`, s.type, s.room ? `قاعة ${s.room}` : null].filter(Boolean).join("، ")}
            trailing={s.room && <RoomLink room={s.room} />}
          />
        ))}
      </List>
    </section>
  );
}

/** What each grade in this one course does to the cumulative GPA. */
function CourseGpa({ course }: { course: Course }) {
  const gpa = useTranscriptStore((s) => s.gpa) ?? 0;
  const completedCourses = useTranscriptStore((s) => s.completedCourses);
  const earned = completedCourses.reduce((sum, c) => sum + (c.creditHours ?? 0), 0);
  const credits = course.credits ?? DEFAULT_COURSE_CREDITS;
  const rows = ["A+", "B+", "C+"].flatMap((g) => {
    const after = gpaAfter(gpa, earned, credits, gradePoints(g) ?? 0);
    return after === null ? [] : [{ g, after }];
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
