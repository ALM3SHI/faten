"use client";

import Link from "next/link";
import { Button, buttonClass } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlaceButton } from "@/components/time/later";
import { formatMinutes } from "@/lib/agenda";
import { lengthInWords, type Due } from "@/lib/due";
import { DAY_END, fitsAt, type Gap } from "@/lib/gaps";

const list = (names: string[]) => names.map((n, i) => (i ? `و${n}` : n)).join(" ");

/** What can go into a free stretch: today's reviews and what was missed, or a new session. */
export function PlaceDialog({ gap, date, due, onClose, onNew }: { gap: Gap; date: Date; due: Due[]; onClose: () => void; /** Without it, a new session is made on «وقتي». */ onNew?: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent dir="rtl" className="max-h-[85vh] gap-4 overflow-y-auto rounded-dialog p-5 sm:max-w-md">
        <DialogHeader className="text-right">
          <DialogTitle className="text-heading font-bold">فاضي {lengthInWords(gap.end - gap.start)}</DialogTitle>
          <DialogDescription className="nums text-small text-ink-muted">
            من {formatMinutes(gap.start)} {gap.end >= DAY_END ? "لين آخر الليل" : `لين ${formatMinutes(gap.end)}`}
            {gap.prayers.length > 0 && `، فيها ${list(gap.prayers)}`}
          </DialogDescription>
        </DialogHeader>
        {due.length > 0 && (
          <ul className="divide-y divide-line">
            {due.map((d) => {
              const at = fitsAt(gap, d.minutes);
              return (
                <li key={d.key} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{d.task.title}</span>
                    <span className="block text-small text-ink-muted">{lengthInWords(d.minutes)}</span>
                  </span>
                  {at === null ? <span className="shrink-0 text-small text-ink-muted">ما يكفيها</span> : <PlaceButton due={d} place={{ date, start: at }} onPlaced={onClose} />}
                </li>
              );
            })}
          </ul>
        )}
        {onNew ? (
          <Button
            onClick={() => {
              onClose();
              onNew();
            }}
          >
            جلسة جديدة
          </Button>
        ) : (
          <Link href={`/time?day=${date.getDay()}`} prefetch={false} className={buttonClass()}>
            جلسة جديدة
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
