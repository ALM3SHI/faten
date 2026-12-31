"use client";

/**
 * The heart of «اليوم»:
 *
 *   • NextUpBody    — what the day's sky (day-sky.tsx) says: the one thing in progress or next, with its action
 *                     (the room / «غبت» for a lecture, «ابدأ» / «تم» for a
 *                     study session, the review plan for an exam).
 *   • TodayTimeline — today in time order; past items fade, every row can
 *                     be acted on in place.
 *   • WeekGlance    — the «وقتي» week strip, small; a day opens «وقتي» on it.
 *
 * All three read the same agenda as «وقتي» (lib/agenda.ts), so the home
 * page and the week never disagree.
 */

import { Fragment, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, MapPin } from "lucide-react";
import { buildAgenda, formatClock, formatMinutes, nextUpWhen, roomHref, weekDates, type AgendaInput, type AgendaItem, type NextUp } from "@/lib/agenda";
import { EXAM_TYPE_LABELS, dayKey } from "@/lib/exams";
import { count } from "@/lib/format-date";
import { courseColors, weekPlan } from "@/lib/plan-week";
import { prayerTimesFor } from "@/lib/prayer-times";
import { toggleSession } from "@/lib/study-session";
import { DAY_OFF_INDEX, useAgendaInput } from "@/lib/use-study-plan";
import { cn } from "@/lib/utils";
import { Button, IconButton, buttonClass } from "@/components/ds/button";
import { EmptyState } from "@/components/ds/states";
import { useProfileStore } from "@/store/profileStore";
import { useDayFocus } from "@/store/dayFocusStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { CourseLink } from "@/components/course/course-link";
import { StartButton } from "@/components/plan/start-button";
import { LectureAbsence } from "@/components/time/parts";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { absenceNote } from "@/lib/today";
import { WeekStrip } from "@/components/time/week-view";

const TYPE_LABEL: Record<string, string> = { study: "مذاكرة", exam: "اختبار", quiz: "كويز", assignment: "تسليم", project: "مشروع", other: "موعد" };
// ── «التالي» ────────────────────────────────────────────────────────────

/** What the sky says: the thing `next` is, when, and what to do about it. */
export function NextUpBody({
  next,
  now,
  today: todayDate,
  input,
  picked,
}: {
  next: NextUp | null;
  /** The moment being shown: the clock, or the hour the sun was pulled to. */
  now: Date;
  today: Date;
  input: AgendaInput;
  picked: boolean;
}) {
  const today = dayKey(todayDate);
  const attendance = useAttendanceRows();
  const hasRecord = useTranscriptStore((s) => s.completedCourses.length + s.currentCourses.length > 0);

  if (!next) {
    const nothingAtAll = input.schedule.length === 0 && input.tasks.length === 0 && input.exams.length === 0;
    if (picked && !nothingAtAll) {
      return (
        <div className="space-y-1">
          <h2 id="next-title" className="text-small font-semibold text-white/90">التالي</h2>
          <p className="font-heading text-title font-bold">ما بقى شي بعد هالوقت</p>
          <p className="text-body text-white/90">وقتك لك.</p>
        </div>
      );
    }
    return (
      <div className="space-y-3">
        <h2 id="next-title" className="text-small font-semibold text-white/90">التالي</h2>
        <p className="font-heading text-title font-bold">{nothingAtAll ? "رتّب أسبوعك وخلّ فطن يذكّرك" : "ما فيه شي قدامك هالأسبوع"}</p>
        <p className="max-w-lg text-body text-white/90">
          {nothingAtAll
            ? "ويصير هنا أول شي عليك كل يوم: المحاضرة الجاية، أو جلسة المذاكرة."
            : "استغلها: ابنِ خطة مذاكرة للأسبوع أو أضف جلسة."}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {nothingAtAll && !hasRecord && (
            <Link data-fennec="upload-record" href="/transcript" prefetch={false} className={buttonClass({ variant: "picture" })}>
              ارفع سجلك
            </Link>
          )}
          {input.schedule.length === 0 && (hasRecord || !nothingAtAll) && (
            <Link data-fennec="upload-schedule" href="/schedule" prefetch={false} className={buttonClass({ variant: "picture" })}>
              ارفع جدولك
            </Link>
          )}
          {input.schedule.length > 0 && (
            <Link href="/time" prefetch={false} className={buttonClass({ variant: "picture" })}>
              ابنِ خطتك
            </Link>
          )}
        </div>
      </div>
    );
  }

  const { item } = next;
  const st = item.kind === "lecture" ? attendance.find((a) => a.code === item.slot.course_code)?.st : undefined;
  const risk = st ? absenceNote(st) : null;
  const when = nextUpWhen(next, now);
  let kind = "";
  let title = "";
  let detail = "";
  if (item.kind === "lecture") {
    kind = "محاضرة";
    title = item.slot.course_name || item.slot.course_code;
    detail = [`حتى ${formatMinutes(item.end)}`, item.slot.room ? `قاعة ${item.slot.room}` : null].filter(Boolean).join("، ");
  } else if (item.kind === "task") {
    kind = item.task.targetDate ? TYPE_LABEL[item.task.taskType ?? "other"] ?? "موعد" : "جلسة مذاكرة";
    title = item.task.title;
    detail = [item.task.courseName || item.task.courseCode, item.task.targetDate ? null : `${item.task.durationMinutes} دقيقة`].filter(Boolean).join("، ");
  } else {
    kind = EXAM_TYPE_LABELS[item.exam.exam_type] ?? "اختبار";
    title = item.exam.subject;
    detail = [`${item.exam.duration_minutes} دقيقة`, item.exam.location].filter(Boolean).join("، ");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h2 id="next-title" className="text-small font-semibold text-white/90">
            {next.now ? "الحين" : "التالي"}: {kind}
          </h2>
          <p className="font-heading text-title font-bold text-balance">{title}</p>
          {detail && <p className="text-body text-white/90">{detail}</p>}
          {risk && <p className="text-body font-bold text-lamp">{risk}</p>}
        </div>
        <span className={cn("nums shrink-0 rounded-full px-3 py-1 text-small font-semibold", next.now ? "bg-white text-brand" : "bg-white/15 text-white")}>{when}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {item.kind === "lecture" && (
          <>
            <Link data-fennec="room" href={roomHref(item.slot.room)} prefetch={false} className={buttonClass({ variant: "picture" })}>
              <MapPin aria-hidden /> وين القاعة؟
            </Link>
            {/* absent from what has begun: before that there is nothing to have missed */}
            {next.now && (
              <span className="[&_button]:h-11 [&_button]:border-white/40 [&_button]:bg-transparent [&_button]:px-4 [&_button]:text-white [&_button]:hover:bg-white/10 [&_button[aria-pressed=true]]:bg-white [&_button[aria-pressed=true]]:text-brand">
                <LectureAbsence code={item.slot.course_code} date={today} today={today} compact />
              </span>
            )}
          </>
        )}
        {item.kind === "task" && !item.task.targetDate && (
          <>
            <StartButton task={item.task} sessionKey={item.key} variant="picture">
              ابدأ الجلسة
            </StartButton>
            <Button onClick={() => toggleSession(item.key)} className="border-white/40 bg-transparent text-white hover:bg-white/10">
              <Check aria-hidden /> خلّصتها
            </Button>
          </>
        )}
        {item.kind === "exam" && (
          <Link href="/exams" prefetch={false} className={buttonClass({ variant: "picture" })}>
            خطة المراجعة
          </Link>
        )}
      </div>
    </div>
  );
}

// ── today, in order ─────────────────────────────────────────────────────

export function TodayTimeline({ now }: { now: Date }) {
  const input = useAgendaInput();
  const items = useMemo(() => buildAgenda(now, { ...input, prayers: prayerTimesFor(now, ["dhuhr", "asr", "maghrib", "isha"]) }), [now, input]);
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  const isDayOff = DAY_OFF_INDEX[dayOff] === now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = dayKey(now);
  const attendance = useAttendanceRows();
  // the line of now goes between what is over and what is not
  const real = items.filter((it) => it.kind !== "prayer");
  const over = (it: AgendaItem) => Math.max(it.end, it.start + 1) <= nowMin;
  const nowAt = real.some(over) ? items.findIndex((it) => !over(it)) : -1;

  return (
    <section data-fennec="day-list" aria-labelledby="today-title" className="flex min-w-0 flex-col rounded-dialog border border-line bg-surface shadow-card">
      <div className="flex items-baseline justify-between px-5 pt-5 pb-2">
        <h2 id="today-title" className="text-heading font-bold">اليوم</h2>
        <Link href="/time" prefetch={false} className="inline-flex items-center gap-0.5 rounded-control text-small font-semibold text-info-ink hover:underline focus-ring">
          الأسبوع كامل <ChevronLeft className="size-4" aria-hidden />
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState mood="sleepy" title={isDayOff ? "يوم راحتك" : "ما عندك محاضرات ولا جلسات اليوم."} text={isDayOff ? "ما فيه شي مجدول. ارتاح." : undefined} className="m-3 flex-1 border-0 py-4 sm:py-8" />
      ) : (
        <ol className="px-5 pb-3">
          {items.map((it, i) => (
            <Fragment key={`${it.kind}-${it.start}-${i}`}>
              {i === nowAt && <NowLine minute={nowMin} />}
              <TimelineRow item={it} past={over(it)} begun={it.start <= nowMin} today={today} note={it.kind === "lecture" && !over(it) ? noteOf(it.slot.course_code) : null} />
            </Fragment>
          ))}
          {nowAt === -1 && real.every(over) && <NowLine minute={nowMin} />}
        </ol>
      )}
    </section>
  );

  function noteOf(code: string) {
    const row = attendance.find((a) => a.code === code);
    return row ? absenceNote(row.st) : null;
  }
}

function NowLine({ minute }: { minute: number }) {
  return (
    <li className="flex items-center gap-3 py-1 text-caption font-bold text-info-ink">
      <span className="nums w-16 shrink-0">الحين</span>
      <span className="h-0.5 flex-1 rounded-full bg-brand" aria-hidden />
      <span className="nums">{formatMinutes(minute)}</span>
    </li>
  );
}

function TimelineRow({ item, past, begun, today, note }: { item: AgendaItem; past: boolean; begun: boolean; today: string; /** What missing it would cost. */ note: string | null }) {
  const pick = useDayFocus((st) => st.pick);
  if (item.kind === "prayer") {
    return (
      <li className="flex items-center gap-3 py-1.5 text-caption text-ink-muted">
        <span className="nums w-16 shrink-0">{formatClock(item.time)}</span>
        {item.name}
      </li>
    );
  }
  // The hour also moves the sun beside it to it.
  const time = (
    <Button
      variant="bare"
      onClick={() => {
        pick(item.start);
        window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }}
      aria-label={`${formatMinutes(item.start)}، شوفها في سماء يومك`}
      className="nums min-h-11 w-16 shrink-0 rounded-control text-start text-small font-semibold hover:text-info-ink"
    >
      {formatMinutes(item.start)}
    </Button>
  );
  return (
    <li className={cn("flex items-center gap-3 border-t border-line py-2 first:border-t-0", past ? "text-ink-muted" : "text-ink")}>
      {time}
      {item.kind === "lecture" && (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold">
              <CourseLink code={item.slot.course_code}>{item.slot.course_name || item.slot.course_code}</CourseLink>
            </p>
            {!past && (
              <p className="text-small text-ink-muted">
                حتى {formatMinutes(item.end)}{item.slot.room ? `، قاعة ${item.slot.room}` : ""}
              </p>
            )}
            {note && <p className="text-small font-semibold text-danger-ink">{note}</p>}
          </div>
          {begun && <LectureAbsence code={item.slot.course_code} date={today} today={today} compact />}
        </>
      )}
      {item.kind === "exam" && (
        <p className="min-w-0 flex-1 text-body font-semibold text-warning-ink">
          {EXAM_TYPE_LABELS[item.exam.exam_type] ?? "اختبار"} {item.exam.subject}
        </p>
      )}
      {item.kind === "task" && item.task.targetDate && (
        <p className="min-w-0 flex-1 text-body">
          <span className="font-medium text-ink-muted">{TYPE_LABEL[item.task.taskType ?? "other"] ?? "موعد"} </span>
          <span className="font-semibold">{item.task.title}</span>
        </p>
      )}
      {item.kind === "task" && !item.task.targetDate && (
        <>
          <p className="min-w-0 flex-1">
            <span className={cn("block text-body font-semibold", item.done && "text-ink-muted line-through")}>{item.task.title}</span>
            <span className="block text-small text-ink-muted">{count(item.task.durationMinutes, "دقيقة", "دقايق")}</span>
          </p>
          {!item.done && !past && <StartButton size="sm" task={item.task} sessionKey={item.key} className="shrink-0" />}
          <IconButton label={item.done ? `إلغاء إنجاز ${item.task.title}` : `تم: ${item.task.title}`} onClick={() => toggleSession(item.key)} aria-pressed={item.done} className="group -me-2.5 shrink-0 rounded-full hover:bg-transparent">
            <span className={cn("flex size-6 items-center justify-center rounded-full border-2 motion-fast transition-colors", item.done ? "border-brand bg-brand text-on-brand" : "border-line-strong group-hover:border-brand")}>
              {item.done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
            </span>
          </IconButton>
        </>
      )}
    </li>
  );
}

// ── the week, at a glance ───────────────────────────────────────────────

export function WeekGlance({ now }: { now: Date }) {
  const router = useRouter();
  const input = useAgendaInput();
  const currentCourses = useTranscriptStore((s) => s.currentCourses);
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  const days = useMemo(() => weekDates(now), [now]);
  const week = useMemo(() => weekPlan(days, input), [days, input]);
  const colors = useMemo(
    () => courseColors([...currentCourses.map((c) => c.code), ...input.tasks.map((t) => t.courseCode), ...input.schedule.map((s) => s.course_code)]),
    [currentCourses, input],
  );
  return (
    <WeekStrip
      compact
      days={days}
      week={week}
      colors={colors}
      selected={-1}
      today={now.getDay()}
      dayOff={DAY_OFF_INDEX[dayOff] ?? -1}
      onSelect={(i) => router.push(`/time?day=${i}`)}
      title="أسبوعك"
    />
  );
}
