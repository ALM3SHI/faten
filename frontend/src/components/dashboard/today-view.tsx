"use client";

/**
 * The heart of «اليوم»:
 *
 *   • MomentBody    — what the day's sky (day-sky.tsx) says: the lecture you
 *                     are in and what is left of it, the next thing, or how
 *                     long you are free and what fits, with its one action.
 *   • TodayTimeline — today in time order (components/time/day-list.tsx, the
 *                     same list as «وقتي»).
 *
 * Both read the same agenda as «وقتي» (lib/agenda.ts), so the home page and
 * the week never disagree.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronLeft, MapPin } from "lucide-react";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { pauseOn } from "@/lib/teaching-days";
import { formatDayShort } from "@/lib/format-date";
import { formatMinutes, isAppointment, nextUpWhen, type AgendaInput, type AgendaItem, type NextUp } from "@/lib/agenda";
import { EXAM_TYPE_LABELS, dayKey } from "@/lib/exams";
import { lengthInWords, type Due } from "@/lib/due";
import { roomOnMap } from "@/lib/rooms";
import { RoomNote } from "@/components/locations/room-note";
import { toggleSession } from "@/lib/study-session";
import type { Moment } from "@/lib/today";
import { cn } from "@/lib/utils";
import { Button, buttonClass } from "@/components/ds/button";
import { StartButton } from "@/components/plan/start-button";
import { DayList } from "@/components/time/day-list";
import { Room } from "@/components/time/parts";

type Timed = NextUp["item"];

/** What a thing is, in one word, and what it is called. */
function nameOf(item: Timed): { kind: string; title: string } {
  if (item.kind === "lecture") return { kind: "محاضرة", title: item.slot.course_name || item.slot.course_code };
  if (item.kind === "exam") return { kind: `اختبار ${EXAM_TYPE_LABELS[item.exam.exam_type] ?? ""}`.trim(), title: item.exam.subject };
  return { kind: isAppointment(item.task) ? "موعد" : "جلسة مذاكرة", title: item.task.title };
}

const list = (names: string[]) => names.map((n, i) => (i ? `و${n}` : n)).join(" ");

function Words({ eyebrow, title, chip, children }: { eyebrow: string; title: ReactNode; chip?: string; children?: ReactNode }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 id="next-title" className="text-small font-semibold text-white/90">{eyebrow}</h2>
        {chip && <span className="nums shrink-0 rounded-full bg-white px-3 py-1 text-small font-bold text-[#2a2466]">{chip}</span>}
      </div>
      <p className="nums mt-1 font-heading text-title font-bold text-balance">{title}</p>
      {children}
    </>
  );
}

const DETAIL = "nums text-body text-white/90";
const ACTIONS = "mt-3 flex flex-wrap items-center gap-2";

/** A thing of today with its own hour: where it is and what to do about it. */
function Actions({ item }: { item: Timed }) {
  if (item.kind === "lecture") {
    const map = roomOnMap(item.slot.room, item.slot.building);
    return map ? (
      <div className={ACTIONS}>
        <Link data-fennec="room" href={map} prefetch={false} className={buttonClass({ variant: "picture" })}>
          <MapPin aria-hidden /> وين القاعة؟
        </Link>
      </div>
    ) : item.slot.room ? (
      <RoomNote picture room={item.slot.room} building={item.slot.building} className="mt-2" />
    ) : null;
  }
  if (item.kind === "exam")
    return item.exam.notes ? <p className={cn(DETAIL, "mt-1")}>{item.exam.notes}</p> : null;
  return isAppointment(item.task) ? null : <SessionActions task={item.task} sessionKey={item.key} />;
}

function SessionActions({ task, sessionKey }: { task: Due["task"]; sessionKey: string }) {
  return (
    <div className={ACTIONS}>
      <StartButton task={task} sessionKey={sessionKey} variant="picture">
        ابدأ الجلسة
      </StartButton>
      <Button variant="pictureQuiet" onClick={() => toggleSession(sessionKey)}>
        <Check aria-hidden /> خلّصتها
      </Button>
    </div>
  );
}

function Where({ item }: { item: Timed }) {
  if (item.kind === "lecture") return <Room slot={item.slot} />;
  if (item.kind === "exam" && item.exam.location) return <p className="text-subheading font-bold">{item.exam.location}</p>;
  return null;
}

/** What this moment is (lib/today.ts), in words. */
export function MomentBody({ moment, now, input, dayOff }: { moment: Moment; now: Date; input: AgendaInput; dayOff: boolean }) {
  const today = dayKey(now);
  const minute = now.getHours() * 60 + now.getMinutes();

  if (input.schedule.length === 0 && input.tasks.length === 0 && input.exams.length === 0) {
    return (
      <Words eyebrow="التالي" title="رتّب أسبوعك وخلّ فطن يذكّرك">
        <p className={cn(DETAIL, "mt-1")}>ويصير هنا أول شي عليك كل يوم: المحاضرة الجاية، أو جلسة المذاكرة.</p>
        <div className={ACTIONS}>
          <Link data-fennec="upload-schedule" href="/schedule" prefetch={false} className={buttonClass({ variant: "picture" })}>
            أضف جدولك
          </Link>
        </div>
      </Words>
    );
  }

  if (moment.kind === "now" || moment.kind === "next") {
    const { item } = moment;
    const begun = moment.kind === "now";
    const { kind, title } = nameOf(item);
    return (
      <Words eyebrow={`${begun ? "الحين" : "التالي"}: ${kind}`} title={title} chip={begun ? `باقي ${lengthInWords(Math.max(1, item.end - minute))}` : moment.inMin < 180 ? `بعد ${lengthInWords(moment.inMin)}` : formatMinutes(item.start)}>
        <p className={DETAIL}>
          {begun ? "" : `${formatMinutes(item.start)}، `}
          {item.kind === "task" && !begun ? lengthInWords(item.end - item.start) : `حتى ${formatMinutes(item.end)}`}
        </p>
        <Where item={item} />
        {!begun && moment.clash && <p className={cn(DETAIL, "mt-1")}>بنفس وقت محاضرة {nameOf(moment.clash).title}.</p>}
        <Actions item={item} />
      </Words>
    );
  }

  if (moment.kind === "gap") {
    const { gap, prayer, fits } = moment;
    const next = gap.next && nameOf(gap.next as Timed);
    return (
      <Words eyebrow={prayer ? `الحين وقت صلاة ${prayer}` : "الحين"} title={<>فاضي لين {formatMinutes(gap.end)}</>} chip={lengthInWords(gap.end - gap.start)}>
        <p className={DETAIL}>
          {gap.prayers.length > 0 && `فيها ${list(gap.prayers)}. `}
          {next && `بعدها ${next.title}.`}
        </p>
        {fits[0] && (
          <>
            <p className="mt-2 text-body">
              {prayer ? "بعد الصلاة تكفي" : "تكفي"} <b>{fits[0].task.title}</b>، {lengthInWords(fits[0].minutes)}.
            </p>
            <SessionActions task={fits[0].task} sessionKey={fits[0].key} />
          </>
        )}
      </Words>
    );
  }

  if (moment.kind === "left") {
    const [first] = moment.due;
    return (
      <Words eyebrow={first.was !== null && first.date !== today ? "فاتتك هالأسبوع" : "باقي عليك"} title={first.task.title} chip={lengthInWords(first.minutes)}>
        <p className={DETAIL}>
          {moment.due[1] ? `وبعدها ${moment.due[1].task.title}.` : "وبعدها وقتك لك."}
        </p>
        <SessionActions task={first.task} sessionKey={first.key} />
      </Words>
    );
  }

  const next = moment.next;
  const pause = pauseOn(now);
  return (
    <Words eyebrow={AR_WEEKDAYS[now.getDay()]} title={moment.empty ? (pause?.title ?? (dayOff ? "يوم راحتك" : "ما عندك شي اليوم")) : "خلص يومك"}>
      {moment.empty && pause?.until && <p className={cn(DETAIL, "mt-1")}>لين {formatDayShort(pause.until)}.</p>}
      {next ? (
        <>
          <p className={cn(DETAIL, "mt-1")}>
            أول شي عليك <b className="text-white">{nameOf(next.item).title}</b>، {nextUpWhen(next)}.
          </p>
          <Where item={next.item} />
          {next.item.kind === "lecture" && <Actions item={next.item} />}
        </>
      ) : (
        <>
          <p className={cn(DETAIL, "mt-1")}>ما فيه شي قدامك. ابنِ خطة مذاكرة أو أضف جلسة.</p>
          <div className={ACTIONS}>
            <Link href={input.schedule.length ? "/time" : "/schedule"} prefetch={false} className={buttonClass({ variant: "picture" })}>
              {input.schedule.length ? "ابنِ خطتك" : "أضف جدولك"}
            </Link>
          </div>
        </>
      )}
    </Words>
  );
}

/** Today in order. */
export function TodayTimeline({ now, items }: { now: Date; items: AgendaItem[] }) {
  return (
    <section data-fennec="day-list" aria-labelledby="today-title" className="flex min-w-0 flex-col rounded-dialog border border-line bg-surface shadow-card">
      <div className="flex items-baseline justify-between px-5 pt-4 pb-1">
        <h2 id="today-title" className="text-heading font-bold">اليوم</h2>
        <Link href="/time" prefetch={false} className="tap-area inline-flex items-center gap-0.5 rounded-control text-small font-semibold text-info-ink hover:underline focus-ring">
          الأسبوع كامل <ChevronLeft className="size-4" aria-hidden />
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="px-5 pt-1 pb-5 text-body text-ink-muted">
          ما فيه شي مجدول اليوم. تبي تذاكر؟{" "}
          <Link href={`/time?day=${now.getDay()}`} prefetch={false} className="rounded-control font-semibold text-info-ink hover:underline focus-ring">أضف جلسة</Link>
        </p>
      ) : (
        <DayList date={now} now={now} items={items} fold className="px-5 pb-4" />
      )}
    </section>
  );
}
