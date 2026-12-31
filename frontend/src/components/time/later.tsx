"use client";

import { useState } from "react";
import { Clock3 } from "lucide-react";
import { Button } from "@/components/ds/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { formatMinutes } from "@/lib/agenda";
import { dayKey } from "@/lib/day";
import type { Due } from "@/lib/due";
import { laterTimes, type Place } from "@/lib/gaps";
import { placeSession } from "@/lib/study-session";
import { toast } from "@/lib/toast";
import { DAY_OFF_INDEX, useAgendaInput } from "@/lib/use-study-plan";
import { useProfileStore } from "@/store/profileStore";

/** «اليوم 5:45 م»، «الثلاثاء 4:00 م». */
export function placeLabel({ date, start }: Place, now = new Date()): string {
  const day = dayKey(date) === dayKey(now) ? "اليوم" : AR_WEEKDAYS[date.getDay()];
  return `${day} ${formatMinutes(start)}`;
}

/** «أجّلها»: three times that are really free, one press each. */
export function Later({ due, hour }: { due: Due; /** The hour it stands at and that is still to come. Without it, it is given one. */ hour?: number }) {
  const label = hour === undefined && due.was === null ? "حدد لها وقت" : "أجّلها";
  const input = useAgendaInput();
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  const [times, setTimes] = useState<Place[] | null>(null);
  return (
    <DropdownMenu onOpenChange={(open) => open && setTimes(laterTimes(due, new Date(), input, DAY_OFF_INDEX[dayOff], 3, hour))}>
      <DropdownMenuTrigger aria-label={`${label}: ${due.task.title}`} className="tap-area inline-flex min-h-8 items-center gap-1 rounded-control text-small font-semibold text-info-ink hover:underline focus-ring">
        <Clock3 className="size-3.5" aria-hidden /> {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-52 p-1.5">
        {times?.map((p) => (
          <DropdownMenuItem
            key={`${dayKey(p.date)}${p.start}`}
            onClick={() => {
              placeSession(due, p);
              toast.success(`حطيتها ${placeLabel(p)}.`);
            }}
            className="nums min-h-11 px-3 text-body font-semibold"
          >
            {placeLabel(p)}
          </DropdownMenuItem>
        ))}
        {times?.length === 0 && (
          <p className="max-w-56 px-3 py-2 text-small text-ink-muted">
            {due.task.review ? "ما بقى وقت يكفيها كاملة هاليوم. لو ما سويتها نوزّعها على الأيام اللي قبل الاختبار." : "ما بقى وقت يكفيها هالأسبوع."}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One session that can go into the free time that was pressed. */
export function PlaceButton({ due, place, onPlaced }: { due: Due; place: Place; onPlaced?: () => void }) {
  return (
    <Button
      size="sm"
      onClick={() => {
        placeSession(due, place);
        toast.success(`حطيتها ${placeLabel(place)}.`);
        onPlaced?.();
      }}
      aria-label={`حط ${due.task.title} ${placeLabel(place)}`}
      className="tap-area nums"
    >
      حطها {formatMinutes(place.start)}
    </Button>
  );
}
