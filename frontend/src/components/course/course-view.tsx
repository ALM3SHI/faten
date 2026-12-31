"use client";

/**
 * One course with everything the student has on it: exams, lectures, study
 * sessions, absences, lecture times and what its grade does to the GPA.
 * Nothing is entered twice — each block reads (and writes) the same store
 * as the page it comes from.
 */

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, MessageSquare, Plus, Star } from "lucide-react";
import { AttendanceCard } from "@/components/attendance/attendance-card";
import { CourseLectures } from "@/components/course/course-lectures";
import { Button, buttonClass } from "@/components/ds/button";
import { PageHeader, SectionHeader } from "@/components/ds/layout";
import { EmptyState } from "@/components/ds/states";
import { List, ListRow, Pill } from "@/components/ds/surface";
import { formatExamDate } from "@/components/exams/exam-card";
import { SectionTabs } from "@/components/section-tabs";
import { RoomLink } from "@/components/time/parts";
import { AR_WEEKDAYS, getCurrentTerm, weekdayIndex } from "@/lib/academic-term";
import { formatClock } from "@/lib/agenda";
import { askChat } from "@/lib/ask-chat";
import { coursesFromSchedule, estimateSessions } from "@/lib/attendance";
import { creditsLabel, examsOf, findCourse, tasksOf, type Course } from "@/lib/courses";
import { EXAM_TYPE_LABELS, dayKey, daysBetween, upcomingExams, weekdayAr, whenLabel } from "@/lib/exams";
import { loadSync } from "@/lib/firebase/lazy";
import { lectureWhen, nextLecture } from "@/lib/today";
import { useClock } from "@/lib/use-now";
import { useCourses } from "@/lib/use-courses";
import { useLatch } from "@/lib/use-latch";
import { useExamsStore } from "@/store/examsStore";
import { taskKey, usePlanStore } from "@/store/planStore";
import { SubjectCover } from "@/components/course/subject-cover";
import { roomName } from "@/lib/rooms";
import { TeacherLine } from "@/components/course/teacher-line";
import { useSoon } from "@/lib/use-soon";

const CourseSessions = dynamic(() => import("@/components/course/course-sessions").then((m) => m.CourseSessions), { ssr: false });
const CourseGpa = dynamic(() => import("@/components/course/course-gpa").then((m) => m.CourseGpa), { ssr: false });
const ExamFormDialog = dynamic(() => import("@/components/exams/exam-form").then((m) => m.ExamFormDialog), { ssr: false });

const DATED_LABEL: Record<string, string> = { exam: "اختبار", quiz: "كويز", assignment: "تسليم", project: "مشروع" };

/** What the first presses here open. */
const SOON = [() => import("@/components/exams/exam-form")];

export function CourseView({ code }: { code: string }) {
  useSoon(SOON);
  const course = findCourse(useCourses(), code);
  const now = useClock();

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
    next ? `المحاضرة الجاية ${lectureWhen(next, now)}${next.slot.room ? `، ${roomName(next.slot.room)}` : ""}` : null,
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
      {course.current && <TeacherLine code={course.code} />}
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
              href="/chat"
              onOpen={() => askChat.hand(`كيف أذاكر مادة ${course.name}؟`)}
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
            detail={[`حتى ${formatClock(s.end_time)}`, s.type, s.room ? roomName(s.room) : null].filter(Boolean).join("، ")}
            trailing={s.room && <RoomLink room={s.room} building={s.building} />}
          />
        ))}
      </List>
    </section>
  );
}

/** What each grade in this one course does to the cumulative GPA. */
