"use client";

/**
 * A day in order, the same on «اليوم» and «وقتي»: lectures, sessions and exams
 * at their hour, the free time between them by its length, prayers as quiet
 * lines, and at the end what is for this day at no hour yet or was missed.
 */

import dynamic from "next/dynamic";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, Pencil, Trash2 } from "lucide-react";
import { CourseLink } from "@/components/course/course-link";
import { Button, IconButton } from "@/components/ds/button";
import { StartButton } from "@/components/plan/start-button";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { Later } from "@/components/time/later";
import { LectureAbsence, Room, RoomLink } from "@/components/time/parts";
import { formatClock, formatMinutes, isAppointment, isOpen, type AgendaItem } from "@/lib/agenda";
import { dayKey, EXAM_TYPE_LABELS } from "@/lib/exams";
import { count } from "@/lib/format-date";
import { asDue, lengthInWords, missedSessions, openSessions, type Due } from "@/lib/due";
import { DAY_END, gapsIn, type Gap } from "@/lib/gaps";
import { toggleSession } from "@/lib/study-session";
import { absenceNote } from "@/lib/today";
import { useAgendaInput } from "@/lib/use-study-plan";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";
import type { PlanTask } from "@/store/planStore";

const PlaceDialog = dynamic(() => import("@/components/time/place-dialog").then((m) => m.PlaceDialog), { ssr: false });

type Item<K extends AgendaItem["kind"]> = Extract<AgendaItem, { kind: K }>;

export interface DayListProps {
  date: Date;
  now: Date;
  items: AgendaItem[];
  /** Put what is over behind one line («اليوم»); «وقتي» shows all of it. */
  fold?: boolean;
  /** «وقتي»: the student's own sessions can be changed there. */
  manage?: { onEdit: (task: PlanTask) => void; onDelete: (task: PlanTask) => void; onNew: () => void };
  className?: string;
}

const TYPE_LABEL: Record<string, string> = { exam: "اختبار", quiz: "كويز", assignment: "تسليم", project: "مشروع" };
const over = (it: AgendaItem, minute: number) => Math.max(it.end, it.start + 1) <= minute;
/** 1 is said without its number: «محاضرة». */
const some = (n: number, one: string, many: string, two: string) => (n === 1 ? one : count(n, one, many, two));

export function DayList({ date, now, items, fold = false, manage, className }: DayListProps) {
  const key = dayKey(date);
  const today = dayKey(now);
  const input = useAgendaInput();
  const absences = useAttendanceStore((s) => s.courses);
  const minute = key < today ? 24 * 60 : key > today ? -1 : now.getHours() * 60 + now.getMinutes();
  const isToday = key === today;
  const missedToday = (it: AgendaItem) => isToday && it.kind === "task" && !it.done && !it.open && !isAppointment(it.task) && over(it, minute);

  const timed = items.filter((it) => !isOpen(it) && !missedToday(it));
  // an absence just written down stays in sight, with its way back
  const absent = (it: AgendaItem) => it.kind === "lecture" && Boolean(absences[it.slot.course_code]?.entries.some((e) => e.date === key));
  const gone = fold && isToday ? timed.filter((it) => over(it, minute) && !absent(it)) : [];
  const rows = timed.filter((it) => !gone.includes(it));
  const rest = items.filter((it): it is Item<"task"> => it.kind === "task" && (isOpen(it) || missedToday(it))).sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)));
  // from the first thing of the day on: before it the day has not begun
  const gaps = useMemo(() => {
    const first = items.find((i) => i.kind !== "prayer" && !isOpen(i));
    return key < today || !first ? [] : gapsIn(items, date, Math.max(minute, first.start));
  }, [items, date, key, today, minute]);
  const [open, setOpen] = useState<Gap | null>(null);
  const due = useMemo(() => {
    if (!open) return [];
    const other = key >= today ? missedSessions(now, input) : [];
    return [...openSessions(items, key), ...other];
  }, [open, items, key, today, now, input]);

  const inGap = gaps.some((g) => g.start === minute);
  // the line of now goes between what is over and what is not
  const nowAt = isToday && !inGap && timed.some((it) => it.kind !== "prayer" && over(it, minute)) ? rows.findIndex((it) => !over(it, minute)) : -1;
  const pending = [...gaps];
  const row = (it: AgendaItem, i: number) => (
    <Row key={`${it.kind}-${it.start}-${i}`} item={it} past={over(it, minute)} begun={it.start <= minute} date={key} today={today} manage={manage} />
  );
  const gapRow = (g: Gap) => <GapRow key={`gap${g.start}`} gap={g} now={g.start === minute} first={g === gaps[0]} onOpen={() => setOpen(g)} />;

  return (
    <div className={className}>
      {gone.length > 0 && (
        <details className="group border-b border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control text-small font-semibold text-ink-muted focus-ring [&::-webkit-details-marker]:hidden">
            راح: {goneLine(gone)}
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ol>{gone.map(row)}</ol>
        </details>
      )}
      <ol>
        {rows.map((it, i) => {
          const before: ReactNode[] = [];
          while (pending.length && pending[0].start <= it.start) before.push(gapRow(pending.shift()!));
          return (
            <Fragment key={`${it.kind}-${it.start}-${i}`}>
              {i === nowAt && <NowLine minute={minute} />}
              {before}
              {row(it, i)}
            </Fragment>
          );
        })}
        {isToday && !inGap && nowAt === -1 && gone.length > 0 && rows.length === 0 && pending.length === 0 && <NowLine minute={minute} />}
        {pending.map(gapRow)}
      </ol>
      {rest.length > 0 && (
        <section aria-label="باقي عليك" className="mt-2 border-t border-line-strong pt-3">
          <h3 className="text-small font-bold text-ink-muted">{isToday ? "باقي عليك، بأي وقت يناسبك" : "له هاليوم، بأي وقت يناسبك"}</h3>
          <ul>
            {rest.map((it) => (
              <SessionRow key={it.key} item={it} date={key} passed={missedToday(it)} manage={manage} />
            ))}
          </ul>
        </section>
      )}
      {open && <PlaceDialog gap={open} date={date} due={due} onClose={() => setOpen(null)} onNew={manage?.onNew} />}
    </div>
  );
}

function goneLine(gone: AgendaItem[]): string {
  const n = (test: (it: AgendaItem) => boolean) => gone.filter(test).length;
  const lectures = n((i) => i.kind === "lecture");
  const sessions = n((i) => i.kind === "task" && !isAppointment(i.task));
  const others = n((i) => i.kind === "exam" || (i.kind === "task" && isAppointment(i.task)));
  return [
    lectures && some(lectures, "محاضرة", "محاضرات", "محاضرتين"),
    sessions && some(sessions, "جلسة", "جلسات", "جلستين"),
    others && some(others, "موعد", "مواعيد", "موعدين"),
  ]
    .filter(Boolean)
    .join(" و") || "الصباح";
}

const TIME = "nums w-16 shrink-0 text-small font-semibold";

function NowLine({ minute }: { minute: number }) {
  return (
    <li className="flex items-center gap-3 py-1.5 text-caption font-bold text-info-ink">
      <span className={TIME}>الحين</span>
      <span className="h-0.5 flex-1 rounded-full bg-brand" aria-hidden />
      <span className="nums">{formatMinutes(minute)}</span>
    </li>
  );
}

/** Free time, said by its length. Pressed, it takes a session. */
function GapRow({ gap, now, first, onOpen }: { gap: Gap; now: boolean; first: boolean; onOpen: () => void }) {
  const tail = gap.next === null;
  return (
    <li className="flex items-center gap-3 border-t border-line py-2 first:border-t-0" data-fennec={first ? "gap" : undefined}>
      <span className={cn(TIME, now ? "text-info-ink" : "text-ink-muted")}>{now ? "الحين" : formatMinutes(gap.start)}</span>
      <Button
        variant="bare"
        onClick={onOpen}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-control border border-dashed px-3 text-start text-small motion-fast transition-colors hover:bg-surface-sunken",
          now ? "border-info-line bg-info-soft text-info-ink" : "border-line-strong text-ink-muted",
        )}
      >
        <span>{tail && gap.end >= DAY_END ? (now ? "فاضي لين آخر الليل" : "بعدها وقتك لك") : <>فاضي <b className="font-bold">{lengthInWords(gap.end - gap.start)}</b></>}</span>
        <span className="shrink-0 font-semibold text-info-ink">حط شي</span>
      </Button>
    </li>
  );
}

const ROW = "flex gap-3 border-t border-line py-2.5 first:border-t-0";

function Row({ item, past, begun, date, today, manage }: { item: AgendaItem; past: boolean; begun: boolean; date: string; today: string; manage: DayListProps["manage"] }) {
  const attendance = useAttendanceRows();
  if (item.kind === "prayer") {
    return (
      <li className="flex items-center gap-3 py-1.5 text-caption text-ink-muted">
        <span className="nums w-16 shrink-0">{formatClock(item.time)}</span>
        {item.name}
      </li>
    );
  }
  if (item.kind === "lecture") {
    const { slot } = item;
    const risk = date === today && !past ? attendance.find((a) => a.code === slot.course_code) : undefined;
    const note = risk ? absenceNote(risk.st) : null;
    return (
      <li className={ROW}>
        <span className={cn(TIME, "pt-0.5", past && "text-ink-muted")}>{formatMinutes(item.start)}</span>
        <div className={cn("min-w-0 flex-1", past && "text-ink-muted")}>
          <p className="text-body font-semibold">
            <CourseLink code={slot.course_code}>{slot.course_name || slot.course_code}</CourseLink>
          </p>
          <p className="text-small text-ink-muted">
            محاضرة، حتى {formatMinutes(item.end)}
          </p>
          <Room slot={slot} className={past ? "text-ink-muted" : undefined} />
          {note && <p className="text-small font-semibold text-danger-ink">{note}</p>}
          <LectureAbsence said={note !== null} code={slot.course_code} date={date} today={today} compact={!manage} begun={begun} />
        </div>
        <RoomLink room={slot.room} building={slot.building} />
      </li>
    );
  }
  if (item.kind === "exam" || isAppointment(item.task)) {
    const exam = item.kind === "exam" ? item.exam : null;
    const task = item.kind === "task" ? item.task : null;
    return (
      <li className={cn(ROW, exam && "-mx-2 my-1 rounded-control border border-warning-line bg-warning-soft px-2 first:border-t")}>
        <span className={cn(TIME, "pt-0.5")}>{formatMinutes(item.start)}</span>
        <div className="min-w-0 flex-1">
          <p className={cn("text-body font-semibold", exam && "text-warning-ink")}>{exam ? `اختبار ${exam.subject}` : task!.title}</p>
          <p className={cn("text-small", exam ? "text-warning-ink" : "text-ink-muted")}>
            {exam ? [EXAM_TYPE_LABELS[exam.exam_type], lengthInWords(exam.duration_minutes), exam.location].filter(Boolean).join("، ") : (TYPE_LABEL[task!.taskType ?? ""] ?? "موعد")}
          </p>
        </div>
      </li>
    );
  }
  return <SessionRow item={item} date={date} hour={item.start} past={past} manage={manage} />;
}

/** A study session: its tick, its start, and another time for it. */
function SessionRow({ item, date, hour, past, passed = false, manage }: { item: Item<"task">; date: string; /** None: it has no hour. */ hour?: number; past?: boolean; /** Its hour went by without it. */ passed?: boolean; manage: DayListProps["manage"] }) {
  const { task, key, done } = item;
  const [why, setWhy] = useState(false);
  const due: Due = asDue(item, date, passed);
  return (
    <li className={cn(ROW, "text-ink")}>
      {hour !== undefined && <span className={cn(TIME, "pt-0.5", past && "text-ink-muted")}>{formatMinutes(hour)}</span>}
      <article className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className={cn("text-body font-semibold", done && "text-ink-muted line-through")}>{task.title}</h3>
            <p className="text-small text-ink-muted">
              {/* a review's title already names its course */}
              {!task.review && task.courseCode && (
                <>
                  <CourseLink code={task.courseCode}>{task.courseName || task.courseCode}</CourseLink>،{" "}
                </>
              )}
              {lengthInWords(task.durationMinutes)}
              {passed && <span className="font-semibold text-warning-ink">، كان وقتها {formatMinutes(item.start)}</span>}
            </p>
          </div>
          <IconButton label={done ? `إلغاء إنجاز ${task.title}` : `تم: ${task.title}`} onClick={() => toggleSession(key)} aria-pressed={done} className="group -me-2.5 -mt-1 shrink-0 rounded-full hover:bg-transparent">
            <span className={cn("flex size-6 items-center justify-center rounded-full border-2 motion-fast transition-colors", done ? "border-brand bg-brand text-on-brand" : "border-line-strong group-hover:border-brand")}>
              {done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
            </span>
          </IconButton>
        </div>
        {!done && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1">
            <StartButton size="sm" task={task} sessionKey={key} className="tap-area" />
            <Later due={due} hour={passed ? undefined : hour} />
            {manage && task.reason && (
              <Button variant="bare" onClick={() => setWhy((w) => !w)} aria-expanded={why} className="tap-area inline-flex min-h-8 items-center gap-1 rounded-control text-small font-semibold text-ink-muted hover:text-ink">
                ليش هذي الجلسة؟
                <ChevronDown className={cn("size-3.5 transition-transform", why && "rotate-180")} aria-hidden />
              </Button>
            )}
            {/* a review moves with its exam and the week: nothing of its own to edit */}
            {manage && !task.review && (
              <span className="ms-auto flex items-center gap-3 lg:gap-1">
                <Button variant="bare" onClick={() => manage.onEdit(task)} aria-label={`تعديل ${task.title}`} className="tap-area inline-flex size-8 items-center justify-center rounded-control text-ink-muted hover:bg-surface-sunken hover:text-ink">
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <Button variant="bare" onClick={() => manage.onDelete(task)} aria-label={`حذف ${task.title}`} className="tap-area inline-flex size-8 items-center justify-center rounded-control text-ink-muted hover:bg-danger-soft hover:text-danger-ink">
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </span>
            )}
          </div>
        )}
        {why && task.reason && <p className="mt-1 text-small text-ink-muted">{task.reason}</p>}
      </article>
    </li>
  );
}
