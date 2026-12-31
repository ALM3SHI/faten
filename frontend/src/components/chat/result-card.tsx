"use client";

/**
 * What an answer found or did, to use where it is (lib/result-cards.ts):
 *   a receipt   it did something: what, what is left, and «تراجع»
 *   a proposal  a study week that is only a proposal until «اعتمدها»
 *   the facts   a day's lectures, the absences left, the coming exams
 * Whether a thing still stands is read from the stores, not remembered: undone
 * here or on another page, the card says so.
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, MapPin, RotateCcw, X } from "lucide-react";
import { Button, buttonClass } from "@/components/ds/button";
import { PageIcon } from "@/components/look/page-icon";
import { formatClock } from "@/lib/agenda";
import { shownAt } from "@/lib/companion";
import { EXAM_TYPE_LABELS, dayKey, daysBetween, parseDay, weekdayAr, whenLabel, type Exam } from "@/lib/exams";
import { count, formatDayShort } from "@/lib/format-date";
import type { AbsenceRow, ResultCard as Card } from "@/lib/result-cards";
import { lengthInWords } from "@/lib/due";
import { roomOnMap } from "@/lib/rooms";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";
import { useCompanion } from "@/store/companionStore";
import { useExamsStore } from "@/store/examsStore";
import { isDatedEvent, isKeyDone, taskKey, usePlanStore, weekKeys, type PlanTask } from "@/store/planStore";
import { useProfileStore } from "@/store/profileStore";

type Of<K extends Card["kind"]> = Extract<Card, { kind: K }>;
interface Props {
  card: Card;
  /** When the answer came: a week changed since is not replaced without a word. */
  at: Date | string;
  /** Under the newest answer: only there is a thing done taken back. */
  latest: boolean;
}

export function ResultCard({ card, at, latest }: Props) {
  switch (card.kind) {
    case "absence":
      return <AbsenceReceipt card={card} latest={latest} />;
    case "exam":
      return <ExamReceipt card={card} latest={latest} />;
    case "session":
      return <SessionReceipt card={card} latest={latest} />;
    case "goal":
      return <GoalReceipt card={card} latest={latest} />;
    case "week":
      return <WeekProposal card={card} at={at} latest={latest} />;
    case "day":
      return <DayFacts card={card} />;
    case "left":
      return <AbsenceFacts card={card} />;
    case "exams":
      return <ExamFacts card={card} />;
  }
}

function Shell({ sign, title, note, children, foot }: { sign: string; title: string; note?: string; children?: ReactNode; foot?: ReactNode }) {
  return (
    <section aria-label={title} className="w-full max-w-lg rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-3">
        <PageIcon href={sign} className="size-8" />
        <div className="min-w-0">
          <h3 className="text-body font-bold">{title}</h3>
          {note && <p className="text-small text-ink-muted">{note}</p>}
        </div>
      </div>
      {children}
      {foot && <div className="mt-4 flex flex-wrap items-center gap-2">{foot}</div>}
    </section>
  );
}

function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} onClick={() => href !== "/time" && useCompanion.setState({ pointTo: shownAt(href, Boolean(usePlanStore.getState().plan?.tasks.length)) })} className={buttonClass()}>
      {children}
    </Link>
  );
}

const day = (key: string) => `${weekdayAr(key)} ${formatDayShort(parseDay(key))}`;
const left = (r: AbsenceRow) => (r.level === "deprived" ? "تعدّيت حد الغياب" : r.remaining === 0 ? "ما بقى لك ولا غياب" : `باقي لك ${r.remaining === 1 ? "غياب واحد" : count(r.remaining, "غياب", "غيابات", "غيابين")}`);
const tone = (r: AbsenceRow) => (r.level === "deprived" || r.level === "danger" ? "text-danger-ink" : r.level === "warning" ? "text-warning-ink" : "text-success-ink");

// ── receipts ─────────────────────────────────────────────────────

function Receipt({ sign, title, what, note, alert, stands, onUndo }: { sign: string; title: string; what: string; note?: ReactNode; alert?: string | null; /** It is still so in the student's data. */ stands: boolean; /** None: nothing of this answer's to take back. */ onUndo?: () => void }) {
  const [undone, setUndone] = useState(false);
  return (
    <section aria-label={title} className="flex w-full max-w-lg flex-wrap items-center gap-x-3 gap-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <PageIcon href={sign} className={cn("size-8", !stands && "opacity-50")} />
      <div className="min-w-0 flex-1 basis-44">
        <h3 className={cn("text-body font-bold", !stands && "text-ink-muted line-through")}>{what}</h3>
        <p role="status" className="text-small text-ink-muted">{stands ? note : undone ? "تراجعت عنها، ورجع كل شي مثل ما كان." : "تغيّرت بعدها، وما عادت مسجّلة كذا."}</p>
        {stands && alert && <p className="mt-1 text-small font-semibold text-warning-ink">{alert}</p>}
      </div>
      {stands && onUndo && (
        <Button
          onClick={() => {
            onUndo();
            setUndone(true);
          }}
        >
          <RotateCcw aria-hidden /> تراجع
        </Button>
      )}
    </section>
  );
}

function AbsenceReceipt({ card, latest }: { card: Of<"absence">; latest: boolean }) {
  const kept = useAttendanceStore((s) => Boolean(s.courses[card.code]?.entries.some((e) => e.id === card.id)));
  const { row } = card;
  return (
    <Receipt
      sign="/attendance"
      title="تسجيل غياب"
      what={`${card.already ? "مسجّل من قبل" : "سجّلت غيابك"}: ${row.name}`}
      note={
        <>
          {day(card.date)}، {card.excused ? "بعذر" : "بدون عذر"}. <span className={cn("font-semibold", tone(row))}>{left(row)}.</span>
        </>
      }
      stands={kept || card.already}
      onUndo={latest && !card.already ? () => useAttendanceStore.getState().removeAbsence(card.code, card.id) : undefined}
    />
  );
}

/** A room's code stays in one piece, read left to right. */
const place = (code: string) => `\u2066${code.replace(/-/g, "\u2011")}\u2069`;
const examLine = (e: Exam) => [day(e.date), e.time && formatClock(e.time), e.location && place(e.location)].filter(Boolean).join("، ");

function ExamReceipt({ card, latest }: { card: Of<"exam">; latest: boolean }) {
  const { exam } = card;
  const kept = useExamsStore((s) => s.exams.some((e) => e.id === exam.id));
  return (
    <Receipt
      sign="/exams"
      title="تسجيل اختبار"
      what={`${card.already ? "مسجّل من قبل" : "سجّلت اختبارك"}: ${exam.subject}`}
      note={`${examLine(exam)}.`}
      alert={card.warning}
      stands={kept || card.already}
      onUndo={latest && !card.already ? () => useExamsStore.getState().removeExam(exam.id) : undefined}
    />
  );
}

const sessionLine = (t: PlanTask) => `${t.targetDate ? day(t.targetDate) : t.suggestedDay} ${formatClock(t.suggestedTime)}، ${count(t.durationMinutes, "دقيقة", "دقايق")}`;

function SessionReceipt({ card, latest }: { card: Of<"session">; latest: boolean }) {
  const { did, task, before } = card;
  const key = taskKey(task);
  const stands = usePlanStore((s) => (did === "done" ? isKeyDone(s.completed, key) : Boolean(s.plan?.tasks.some((t) => taskKey(t) === key))));
  const undo = {
    added: () => usePlanStore.getState().removeTask(key),
    done: () => usePlanStore.getState().toggleTaskDone(key),
    moved: before ? () => usePlanStore.getState().updateTask(key, before) : undefined,
  }[did];
  return (
    <Receipt
      sign="/schedule"
      title="جلسة مذاكرة"
      what={`${{ added: "أضفت", moved: "عدّلت", done: "علّمتها منجزة" }[did]}: ${task.title}`}
      note={`${sessionLine(task)}${before ? `. كانت ${sessionLine(before)}` : ""}.`}
      stands={stands}
      onUndo={latest ? undo : undefined}
    />
  );
}

function GoalReceipt({ card, latest }: { card: Of<"goal">; latest: boolean }) {
  const stands = useProfileStore((s) => s.goals.targetGpa === card.target);
  return (
    <Receipt
      sign="/gpa"
      title="المعدل المستهدف"
      what={`معدلك المستهدف صار ${card.target.toFixed(2)}`}
      note={`كان ${card.before.toFixed(2)}.`}
      stands={stands}
      onUndo={latest ? () => useProfileStore.getState().setGoals({ targetGpa: card.before }) : undefined}
    />
  );
}

// ── a proposed week ──────────────────────────────────────────────

const WEEK = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const sessions = (n: number) => (n === 1 ? "جلسة وحدة" : count(n, "جلسة", "جلسات", "جلستين"));

function WeekProposal({ card, at, latest }: { card: Of<"week">; at: Date | string; latest: boolean }) {
  const { plan, generatedAt, undo, adoptWeek, undoWeek } = usePlanStore();
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [back, setBack] = useState(false);

  const from = weekKeys(card.plan);
  const mine = (plan?.tasks ?? []).filter((t) => !isDatedEvent(t));
  const taken = undo?.from === from && undo.taken === weekKeys(plan);
  // taken before the page was opened again: it is their week, and there is no way back from here
  const proposed = new Set(from.split("\n"));
  const theirs = taken || (mine.length > 0 && weekKeys({ tasks: mine }).split("\n").every((k) => proposed.has(k)));
  const changed = !latest || mine.length !== card.replaces || (generatedAt !== null && new Date(generatedAt) > new Date(at));

  const kept = card.plan.tasks.filter((_, i) => !off.has(i));
  const total = kept.reduce((n, t) => n + t.durationMinutes, 0);
  const take = () => {
    adoptWeek(off.size ? { ...card.plan, tasks: kept, dailySummary: [] } : card.plan, from);
    setAsking(false);
    setEditing(false);
    setBack(false);
  };
  const flip = (i: number) =>
    setOff((cur) => {
      const next = new Set(cur);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  const days = WEEK.map((name) => ({ name, items: card.plan.tasks.map((t, i) => ({ t, i })).filter(({ t, i }) => t.suggestedDay === name && (editing || !off.has(i))).sort((a, b) => a.t.suggestedTime.localeCompare(b.t.suggestedTime)) })).filter((d) => d.items.length);

  return (
    <Shell
      sign="/schedule"
      title={theirs ? "هذا أسبوعك الحين" : "أسبوع أقترحه عليك"}
      note={`${sessions(kept.length)}، ${lengthInWords(total)}. ${theirs ? "محفوظ في «وقتي»." : "ما انحفظ للحين."}`}
      foot={
        theirs ? (
          <>
            {taken && (
              <Button onClick={() => setBack(undoWeek())}>
                <RotateCcw aria-hidden /> تراجع
              </Button>
            )}
            <Go href="/time">افتح «وقتي»</Go>
          </>
        ) : asking ? (
          <>
            {/* where «اعتمدها» was: a second tap of the same finger must not replace the week */}
            <Button onClick={() => setAsking(false)}>خلّ أسبوعي</Button>
            <Button variant="primary" onClick={take}>استبدلها</Button>
          </>
        ) : (
          <>
            <Button variant="primary" disabled={!kept.length} onClick={() => (changed && mine.length ? setAsking(true) : take())}>
              <Check aria-hidden /> {off.size ? `اعتمد ${sessions(kept.length)}` : "اعتمدها"}
            </Button>
            <Button onClick={() => setEditing(!editing)}>{editing ? "خلّصت التعديل" : "عدّلها"}</Button>
          </>
        )
      }
    >
      <dl className="mt-3 divide-y divide-line border-y border-line">
        {days.map((d) => (
          <div key={d.name} className="flex gap-3 py-2">
            <dt className={cn("w-16 shrink-0 text-small font-bold", editing && "pt-2.5")}>{d.name}</dt>
            <dd className="min-w-0 flex-1 space-y-1">
              {d.items.map(({ t, i }) => (
                <div key={i} className={cn("flex items-center gap-3 text-small", off.has(i) && "text-ink-muted")}>
                  <span className="nums w-16 shrink-0 text-ink-muted">{formatClock(t.suggestedTime)}</span>
                  <span className={cn("min-w-0 flex-1", off.has(i) && "line-through")}>
                    {t.courseName || t.title}
                    {t.reason.startsWith("اختبار") && <span className="block text-caption text-ink-muted">{t.reason}</span>}
                  </span>
                  {editing ? (
                    <Button variant="quiet" size="sm" onClick={() => flip(i)} aria-label={`${off.has(i) ? "رجّع" : "شيل"} ${t.courseName || t.title}، ${d.name} ${formatClock(t.suggestedTime)}`} className="size-11 px-0">
                      {off.has(i) ? <RotateCcw aria-hidden /> : <X aria-hidden />}
                    </Button>
                  ) : (
                    <span className="nums shrink-0 text-ink-muted">{t.durationMinutes} د</span>
                  )}
                </div>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p role="status" className="mt-3 text-small text-ink-muted empty:hidden">
        {theirs
          ? null
          : asking
            ? <span className="font-semibold text-warning-ink">{latest ? "أسبوعك تغيّر بعد هذا الاقتراح، وفيه" : "هذا اقتراح قديم، وأسبوعك فيه"} الحين {sessions(mine.length)}. تستبدلها؟</span>
            : [back && "رجّعت أسبوعك مثل ما كان.", mine.length > 0 && `إذا اعتمدتها تحل محل ${sessions(mine.length)} في أسبوعك. المواعيد اللي سجّلتها بتاريخ تبقى.`].filter(Boolean).join(" ")}
      </p>
    </Shell>
  );
}

// ── facts ────────────────────────────────────────────────────────

function DayFacts({ card }: { card: Of<"day"> }) {
  return (
    <Shell sign="/schedule" title={`محاضرات ${card.weekday || weekdayAr(card.date)}`} note={formatDayShort(parseDay(card.date))}>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {card.lectures.map((l) => {
          const way = roomOnMap(l.room, l.building);
          return (
            <li key={l.start + l.course} className="flex items-center gap-3 pt-2.5 not-last:pb-2.5">
              <span className="nums w-18 shrink-0 text-small">
                <span className="block font-semibold">{formatClock(l.start)}</span>
                {l.end && <span className="block text-caption text-ink-muted">لين {formatClock(l.end)}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">{l.course}</span>
                {l.room && !way && <span className="block text-small text-ink-muted">قاعة <bdi dir="ltr">{l.room}</bdi></span>}
                {l.prayer && <span className="block text-small text-ink-muted">وقت الصلاة خلالها: {l.prayer}</span>}
              </span>
              {way && (
                <Link href={way} prefetch={false} className={buttonClass()}>
                  <MapPin aria-hidden /> قاعة <bdi dir="ltr">{l.room}</bdi>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function AbsenceFacts({ card }: { card: Of<"left"> }) {
  return (
    <Shell sign="/attendance" title={card.rows.length > 1 ? "الأقرب لحد الغياب" : "غيابك"} foot={<Go href="/attendance">سجّل غياب</Go>}>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {card.rows.map((r) => (
          <li key={r.code || r.name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5">
            <span className="text-body font-semibold">{r.name}</span>
            <span className="text-small">
              <span className={cn("font-semibold", tone(r))}>{left(r)}</span>
              <span className="nums text-ink-muted"> ({r.unexcused} من {r.allowed} بدون عذر)</span>
            </span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

function ExamFacts({ card }: { card: Of<"exams"> }) {
  const today = dayKey(new Date());
  return (
    <Shell sign="/exams" title={card.exams.length > 1 ? "اختباراتك الجاية" : "اختبارك الجاي"} foot={<Go href="/study">{card.exams.length > 1 ? "ذاكر للأقرب" : "ذاكر له"}</Go>}>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {card.exams.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-body font-semibold">{e.subject}</span>
              <span className="block text-small text-ink-muted">{EXAM_TYPE_LABELS[e.exam_type]}، {examLine(e)}</span>
            </span>
            <span className="shrink-0 text-small font-semibold">{e.date < today ? "انتهى" : whenLabel(daysBetween(today, e.date))}</span>
          </li>
        ))}
      </ul>
      {card.warning && <p className="mt-3 text-small font-semibold text-warning-ink">{card.warning}</p>}
    </Shell>
  );
}
