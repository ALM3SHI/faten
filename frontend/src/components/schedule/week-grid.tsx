"use client";

import { useEffect, useMemo, useState } from "react";
import { Moon } from "lucide-react";
import { CourseLink } from "@/components/course/course-link";
import { weekdayIndex } from "@/lib/academic-term";
import { formatClock } from "@/lib/agenda";
import { count } from "@/lib/format-date";
import { dateOfWeekday, prayerDuringLecture, prayerTimesFor, toMinutes, type PrayerTime } from "@/lib/prayer-times";
import { cn } from "@/lib/utils";
import { WEEK_DAYS, type ScheduleSlot } from "@/store/scheduleStore";

type DayItem =
  | { kind: "slot"; slot: ScheduleSlot; prayer: PrayerTime | null; at: number }
  | { kind: "prayer"; prayer: PrayerTime; at: number };

/** The saved week, a column to each day. */
export function WeekGrid({ slots, showPrayers, next }: { slots: ScheduleSlot[]; showPrayers: boolean; /** The lecture in progress or next. */ next: ScheduleSlot | null }) {
  // Prayer times for each weekday of the current week (client clock).
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date());
  }, []);
  const prayersByDay = useMemo(() => {
    const map = new Map<string, PrayerTime[]>();
    if (!today) return map;
    for (const day of WEEK_DAYS) {
      map.set(day, prayerTimesFor(dateOfWeekday(today, weekdayIndex(day)), ["dhuhr", "asr", "maghrib"]));
    }
    return map;
  }, [today]);

  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-6 md:grid-cols-2 lg:grid-cols-5">
      {WEEK_DAYS.map((day) => {
        const daySlots = slots
          .filter((s) => s.day === day)
          .sort((a, b) => a.start_time.localeCompare(b.start_time));
        const prayers = showPrayers ? prayersByDay.get(day) ?? [] : [];
        const items: DayItem[] = [
          ...daySlots.map((slot) => ({
            kind: "slot" as const,
            slot,
            prayer: prayers.find((p) => prayerDuringLecture(p.time, slot.start_time, slot.end_time)) ?? null,
            at: toMinutes(slot.start_time),
          })),
          ...prayers.map((prayer) => ({ kind: "prayer" as const, prayer, at: toMinutes(prayer.time) })),
        ].sort((a, b) => a.at - b.at);
        const isToday = today !== null && weekdayIndex(day) === today.getDay();
        const empty = daySlots.length === 0 && prayers.length === 0;
        return (
          <section key={day} aria-label={day}>
            <div className={cn("mb-2 flex items-baseline justify-between gap-2 border-b-2 pb-2", isToday ? "border-brand" : "border-line")}>
              <h3 className="font-bold">
                {day}
                {isToday && <span className="ms-2 rounded-full bg-brand px-2 py-0.5 text-caption text-on-brand">اليوم</span>}
              </h3>
              <span className="text-caption text-ink-muted">
                {daySlots.length === 0 ? "فاضي" : daySlots.length === 1 ? "محاضرة وحدة" : count(daySlots.length, "محاضرة", "محاضرات", "محاضرتين")}
              </span>
            </div>
            {/* an empty day is just its header on phones; full height beside the others on wide screens */}
            <div className={cn("flex-col gap-2", empty ? "hidden" : "flex")}>
              {items.map((it, i) =>
                it.kind === "slot" ? (
                  <SlotCard key={`${day}-s${i}`} slot={it.slot} prayer={it.prayer} next={it.slot === next} />
                ) : (
                  <PrayerRow key={`${day}-p${i}`} prayer={it.prayer} />
                ),
              )}
            </div>
          </section>
        );
      })}
      {showPrayers && (
        <p className="col-span-full text-caption text-ink-muted text-center">
          أوقات الصلاة لهذا الأسبوع بتوقيت مكة المكرمة (تقويم أم القرى).
        </p>
      )}
    </div>
  );
}

function PrayerRow({ prayer }: { prayer: PrayerTime }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-control bg-success-soft border border-success-line text-caption text-success-ink font-bold">
      <Moon className="w-3 h-3" />
      صلاة {prayer.name}
      <span className="ms-auto">{formatClock(prayer.time)}</span>
    </div>
  );
}

function SlotCard({ slot, prayer, next }: { slot: ScheduleSlot; prayer?: PrayerTime | null; next: boolean }) {
  const isLab = slot.type === "عملي";
  const room = [slot.building && `مبنى ${slot.building}`, slot.room && (/^[^\dA-Za-z]/.test(slot.room) ? slot.room : `قاعة \u2066${slot.room}\u2069`)].filter(Boolean).join("، ");
  return (
    <div className={cn("rounded-control border-s-4 px-3 py-2.5", isLab ? "border-warning-ink bg-warning-soft" : "border-brand bg-info-soft", next && "ring-2 ring-brand")}>
      {next && <p className="text-caption font-bold text-info-ink">الجاية</p>}
      <p className="text-small font-bold">{slot.course_code ? <CourseLink code={slot.course_code}>{slot.course_name || slot.course_code}</CourseLink> : slot.course_name || "—"}</p>
      <p className="mt-0.5 text-caption text-ink">
        {formatClock(slot.start_time)} إلى {formatClock(slot.end_time)}
      </p>
      <p className="text-caption text-ink-muted">
        {[room, isLab ? "عملي" : null].filter(Boolean).join("، ")}
      </p>
      {prayer && (
        <p className="mt-1 flex items-center gap-1 text-caption font-semibold text-success-ink">
          <Moon className="size-3" aria-hidden />
          صلاة {prayer.name} {formatClock(prayer.time)} أثناء المحاضرة
        </p>
      )}
    </div>
  );
}
