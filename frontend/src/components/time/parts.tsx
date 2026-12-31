"use client";

/**
 * Small pieces shared by «وقتي» (components/time/week-view.tsx) and
 * «اليوم» (app/dashboard/page.tsx): the next-exam banner, the absence
 * button on a lecture, the room and its link, and the list of «وقتي» tools.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ds/button";
import { MapPin } from "lucide-react";
import { formatClock } from "@/lib/agenda";
import { EXAM_TYPE_LABELS, daysBetween, upcomingExams, weekdayAr, whenLabel } from "@/lib/exams";
import { roomOnMap } from "@/lib/rooms";
import type { AbsenceLevel } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";
import { useExamsStore } from "@/store/examsStore";
import type { ScheduleSlot } from "@/store/scheduleStore";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { feel } from "@/store/fennecStore";
import { PageIcon } from "@/components/look/page-icon";

const LEVEL_TONE: Record<AbsenceLevel, string> = {
  safe: "text-success-ink",
  warning: "text-warning-ink",
  danger: "text-danger-ink",
  deprived: "text-danger-ink",
};

/** «أقرب اختبار» and how far it is; nothing when no exam is ahead. `action`: what can be done about it today. */
export function NextExam({ today, action, className }: { today: string; action?: ReactNode; className?: string }) {
  const exam = upcomingExams(useExamsStore((s) => s.exams), today)[0];
  if (!exam) return null;
  return (
    <div data-fennec="exam-next" className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-warning-line bg-warning-soft px-5 py-4", className)}>
      <Link href="/exams" prefetch={false} className="flex min-w-0 flex-1 basis-56 items-center justify-between gap-4 rounded-control focus-ring">
        <span className="min-w-0">
          <span className="block text-caption font-bold text-warning-ink">أقرب اختبار، {EXAM_TYPE_LABELS[exam.exam_type] ?? "اختبار"}</span>
          <span className="block font-bold text-ink">{exam.subject}</span>
          <span className="nums block text-small text-ink-muted">
            {weekdayAr(exam.date)} {exam.date.split("-").reverse().slice(0, 2).map(Number).join("/")}
            {exam.time ? `، ${formatClock(exam.time)}` : ""}
          </span>
        </span>
        <span className="nums shrink-0 text-subheading font-bold text-warning-ink">{whenLabel(daysBetween(today, exam.date))}</span>
      </Link>
      {action}
    </div>
  );
}

/**
 * «غبت» on a lecture that has begun, then what was written down and the two
 * ways to change it. Beside it, unless `compact`, how the course stands.
 */
export function LectureAbsence({ said = false, code, date, today, compact = false, begun = true }: { /** The line above it warns already. */ said?: boolean; code: string; date: string; today: string; compact?: boolean; /** Today's lecture has started: before that there is nothing to have missed. */ begun?: boolean }) {
  // Select the stored object itself: a fresh `?? []` would be a new value on
  // every render and loop the store subscription forever.
  const record = useAttendanceStore((s) => s.courses[code]);
  const { addAbsence, removeAbsence, toggleExcused } = useAttendanceStore.getState();
  const row = useAttendanceRows().find((r) => r.code === code);
  const marked = record?.entries.find((e) => e.date === date);
  const canMark = date < today || (date === today && begun);
  const standing = row && !compact && !said ? (
    <span className={cn("text-small font-semibold", LEVEL_TONE[row.st.level])}>
      {row.st.level === "deprived" ? "تجاوزت حد الغياب" : `الغياب ${row.st.unexcused} من ${row.st.maxUnexcused} بدون عذر`}
    </span>
  ) : null;
  const link = "tap-area min-h-8 rounded-control font-bold text-info-ink underline underline-offset-4";

  if (marked) {
    return (
      <span role="status" className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-muted">
        <b className={marked.excused ? "text-ink" : "text-danger-ink"}>{marked.excused ? "غبت بعذر" : "سجّلتها بدون عذر"}</b>
        <Button variant="bare" onClick={() => toggleExcused(code, marked.id)} className={link}>
          {marked.excused ? "بدون عذر" : "عندك عذر؟"}
        </Button>
        <Button
          variant="bare"
          onClick={() => {
            removeAbsence(code, marked.id);
            feel("happy", { ms: 1500, words: "تمام، شلتها." });
          }}
          className={link}
        >
          تراجع
        </Button>
        {standing}
      </span>
    );
  }
  if (!canMark && !standing) return null;
  return (
    <span className="mt-1 flex items-center gap-3">
      {canMark && (
        <Button
          variant="bare"
          onClick={() => {
            addAbsence(code, date, false);
            feel("worried", { ms: 2000, words: "سجّلتها عليك." });
          }}
          className="tap-area h-8 rounded-full border border-line-strong px-3 text-small font-semibold text-ink-muted motion-fast transition-colors hover:bg-surface-sunken hover:text-ink"
        >
          غبت
        </Button>
      )}
      {standing}
    </span>
  );
}

/** Where a lecture is, large enough to read while walking. */
export function Room({ slot, className }: { slot: Pick<ScheduleSlot, "room" | "building">; className?: string }) {
  const room = String(slot.room ?? "").trim();
  if (!room && !slot.building) return null;
  const named = /^[^\d\sA-Za-z]/.test(room);
  return (
    <p className={cn("text-subheading font-bold", className)}>
      {slot.building && <>مبنى <bdi>{slot.building}</bdi>{room && "، "}</>}
      {room && (named ? room : <>قاعة <bdi dir="ltr">{room}</bdi></>)}
    </p>
  );
}

/** «وين القاعة؟»: only for a room the plan of the building really has. */
export function RoomLink({ room, building, className }: { room?: string | null; building?: string | null; className?: string }) {
  const href = roomOnMap(room, building);
  if (!href) return null;
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={`وين القاعة ${room}؟`}
      title="وين القاعة؟"
      className={cn("flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-sunken hover:text-info-ink focus-ring", className)}
    >
      <MapPin className="size-4" aria-hidden />
    </Link>
  );
}

const TOOLS = [
  { href: "/schedule", label: "الجدول" },
  { href: "/exams", label: "الاختبارات" },
  { href: "/attendance", label: "الغياب" },
  { href: "/pomodoro", label: "جلسة تركيز" },
];

/**
 * The same pages under the title of «وقتي» on phones and tablets, where there
 * is no sidebar to list them.
 */
export function QuickTools() {
  return (
    <section aria-label="كل أدوات وقتي" className="lg:hidden">
      <ul className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {TOOLS.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} prefetch={false} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-card border border-line bg-surface px-1 py-2 text-center text-caption font-bold hover:bg-surface-sunken transition-colors focus-ring">
              <PageIcon href={href} className="size-9" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
