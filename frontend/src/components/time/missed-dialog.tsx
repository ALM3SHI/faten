"use client";

import Link from "next/link";
import { Button } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlaceButton, placeLabel } from "@/components/time/later";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { formatMinutes } from "@/lib/agenda";
import { count } from "@/lib/format-date";
import { dayKey, parseDay } from "@/lib/day";
import { lengthInWords, missedSessions } from "@/lib/due";
import { placesFor } from "@/lib/gaps";
import { DAY_OFF_INDEX, useAgendaInput } from "@/lib/use-study-plan";
import { useProfileStore } from "@/store/profileStore";
import { placeSession } from "@/lib/study-session";
import { toast } from "@/lib/toast";

/**
 * What was missed this week, each with a free time of its own to go into. Left
 * alone they stay undone: nothing here says that something was done.
 */
export function MissedDialog({
  open,
  onOpenChange,
  onQuiet,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** «مو لازم»: do not bring these up again. */
  onQuiet?: () => void;
}) {
  const input = useAgendaInput();
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  const restDay = DAY_OFF_INDEX[dayOff];
  const now = new Date();
  const missed = open ? missedSessions(now, input).filter((d) => d.date !== dayKey(now)) : [];
  const places = open ? placesFor(missed, now, input, restDay) : [];
  const ready = missed.flatMap((due, i) => (places[i] ? [{ due, place: places[i] }] : []));
  const done = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="flex max-h-[88vh] flex-col gap-4 rounded-dialog p-5 sm:max-w-lg">
        <DialogHeader className="text-right">
          <DialogTitle className="text-heading font-bold">فاتتك {count(missed.length, "جلسة", "جلسات", "جلستين").replace(/^1 /, "")}</DialogTitle>
          <DialogDescription className="text-small text-ink-muted">
            {ready.length ? "لقيت لها أوقات فاضية بين محاضراتك وصلاتك. جدولك الأسبوعي يبقى مثل ما هو." : "ما بقى وقت يكفيها هالأسبوع، وترجع لك بوقتها الأسبوع الجاي."}
          </DialogDescription>
        </DialogHeader>
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto border-y border-line">
          {missed.map((due, i) => (
            <li key={due.key} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">{due.task.title}</span>
                <span className="nums block text-small text-ink-muted">
                  {lengthInWords(due.minutes)}، كانت {AR_WEEKDAYS[parseDay(due.date).getDay()]} {formatMinutes(due.was ?? 0)}
                </span>
                {places[i] && <span className="nums block text-small font-semibold text-info-ink">{placeLabel(places[i], now)}، وقت فاضي</span>}
              </span>
              {places[i] ? <PlaceButton due={due} place={places[i]} onPlaced={missed.length === 1 ? done : undefined} /> : <span className="shrink-0 text-small text-ink-muted">ما لها وقت</span>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          {ready.length > 1 && (
            <Button
              variant="primary"
              onClick={() => {
                for (const { due, place } of ready) placeSession(due, place);
                toast.success(`حطيت ${count(ready.length, "جلسة", "جلسات", "جلستين")} في وقتك الفاضي.`);
                done();
              }}
            >
              حطها كلها
            </Button>
          )}
          {onQuiet && (
            <Button variant="quiet" onClick={onQuiet}>
              مو لازم
            </Button>
          )}
          <Link href="/time" prefetch={false} className="ms-auto rounded-control text-small font-semibold text-info-ink hover:underline focus-ring">
            أو ابنِ الأسبوع من جديد
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
