"use client";

import { Button } from "@/components/ds/button";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { pauseOn } from "@/lib/teaching-days";
import type { AgendaItem } from "@/lib/agenda";
import { lengthInWords } from "@/lib/due";
import { blocksOf, hoursShown, unplacedOf, type Block, type weekPlan } from "@/lib/plan-week";
import { cn } from "@/lib/utils";

const SHORT_DAYS = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

const BLOCK: Record<Block["kind"], string> = {
  lecture: "bg-ink-muted/45",
  study: "border-2 border-info-ink bg-info-soft",
  exam: "z-10 border-2 border-warning-ink bg-lamp",
  date: "border-2 border-warning-ink bg-warning-soft",
};

/** Friday and Saturday are off in any week. */
const PLAIN_REST = new Set([5, 6]);

/** «8 ص», «4 م». */
const hour = (m: number) => `${(m / 60) % 12 || 12} ${m < 720 || m >= 1440 ? "ص" : "م"}`;

/** Seven days side by side on one clock: what is empty is free. A day opens under it. */
export function WeekStrip({
  days,
  week,
  selected,
  today,
  dayOff,
  onSelect,
}: {
  days: Date[];
  week: ReturnType<typeof weekPlan>;
  selected: number;
  today: number;
  dayOff: number;
  onSelect: (i: number) => void;
}) {
  const blocks = week.map((d) => blocksOf(d.items));
  const { from, to, lines } = hoursShown(blocks);
  const at = (m: number) => `${((m - from) / (to - from)) * 100}%`;
  const monthOf = (d: Date) => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long" }).format(d);
  const has = (kind: Block["kind"]) => blocks.some((d) => d.some((b) => b.kind === kind));

  return (
    <section aria-labelledby="week-strip-title" className="rounded-card border border-line bg-surface p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
        <h2 id="week-strip-title" className="font-bold">
          أسبوعك <span className="nums">{days[0].getDate()}{days[0].getMonth() !== days[6].getMonth() && ` ${monthOf(days[0])}`} إلى {days[6].getDate()}</span> {monthOf(days[6])}
        </h2>
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted" aria-label="دليل الألوان">
          <Key className={BLOCK.lecture}>محاضرة</Key>
          <Key className={BLOCK.study}>مذاكرة</Key>
          {blocks.some((d) => d.some((b) => b.done)) && <Key className="bg-info-ink">خلّصتها</Key>}
          {week.some((d) => unplacedOf(d.items) > 0) && <li><b className="nums text-info-ink">+</b> مراجعة ما لها وقت</li>}
          {has("exam") && <Key className={BLOCK.exam}>اختبار</Key>}
          {has("date") && <Key className={BLOCK.date}>موعد</Key>}
        </ul>
      </div>
      <div className="flex">
        {/* the clock both sides share */}
        <div className="nums relative me-1.5 mt-14 h-40 w-8 shrink-0 text-caption text-ink-muted sm:h-52" aria-hidden>
          {lines.map((m) => (
            <span key={m} className="absolute end-0 -translate-y-1/2 whitespace-nowrap" style={{ top: at(m) }}>{hour(m)}</span>
          ))}
        </div>
        <div role="tablist" aria-label="أيام الأسبوع" className="grid flex-1 grid-cols-7 gap-0.5 sm:gap-2">
          {days.map((d, i) => {
            const on = i === selected;
            const exam = blocks[i].some((b) => b.kind === "exam");
            const more = unplacedOf(week[i].items);
            const pause = pauseOn(d);
            const foot = exam ? "اختبار" : more ? `+${more} د` : i === dayOff ? "راحة" : pause && !PLAIN_REST.has(i) ? (pause.title.startsWith("إجازة") ? "إجازة" : "نهائيات") : "";
            return (
              <Button
                key={i}
                variant="bare"
                role="tab"
                aria-selected={on}
                onClick={() => onSelect(i)}
                className={cn("flex min-w-0 flex-col items-stretch rounded-control motion-fast transition-colors", on ? "bg-info-soft" : "hover:bg-surface-sunken")}
              >
                <span className="sr-only">{nameOf(i, d, week[i], i === today, i === dayOff)}</span>
                <span aria-hidden className="flex h-14 flex-col items-center justify-center leading-tight">
                  <span className={cn("text-caption", on ? "font-bold text-info-ink" : "text-ink-muted")}>{SHORT_DAYS[i]}</span>
                  <span className={cn("nums flex size-7 items-center justify-center rounded-full text-subheading font-bold", i === today && "bg-brand text-on-brand")}>{d.getDate()}</span>
                </span>
                <span aria-hidden className="relative mb-6 block h-40 sm:h-52">
                  {lines.map((m) => (
                    <span key={m} className="absolute inset-x-0 border-t border-line" style={{ top: at(m) }} />
                  ))}
                  {blocks[i].map((b) => (
                    <span
                      key={b.key}
                      className={cn("absolute inset-x-1 rounded-sm sm:inset-x-2", BLOCK[b.kind], b.done && "bg-info-ink")}
                      style={{ top: at(b.start), height: `calc(${((b.end - b.start) / (to - from)) * 100}% - 1px)` }}
                    />
                  ))}
                  <span className={cn("absolute inset-x-0 top-full mt-1 text-center text-caption font-bold", exam ? "text-warning-ink" : more ? "text-info-ink" : "text-ink-muted")}>{foot}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Key({ className, children }: { className: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cn("size-3 rounded-sm", className)} aria-hidden /> {children}
    </li>
  );
}

/** The whole day in words: what a screen reader hears instead of the blocks. */
function nameOf(i: number, d: Date, { load, items }: { load: ReturnType<typeof weekPlan>[number]["load"]; items: AgendaItem[] }, isToday: boolean, isDayOff: boolean): string {
  const exams = items.flatMap((it) => (it.kind === "exam" ? [it.exam.subject] : []));
  return [
    `${AR_WEEKDAYS[i]} ${d.getDate()}`,
    isToday ? "اليوم" : null,
    isDayOff ? "يوم راحتك" : null,
    pauseOn(d)?.title ?? null,
    exams.length ? `اختبار ${exams.join(" و")}` : null,
    load.lectureMin ? `محاضرات ${lengthInWords(load.lectureMin)}` : null,
    load.studyMin ? `مذاكرة ${lengthInWords(load.studyMin)}${load.doneMin ? `، أنجزت ${lengthInWords(load.doneMin)}` : ""}` : "بدون مذاكرة",
  ]
    .filter(Boolean)
    .join("، ");
}
