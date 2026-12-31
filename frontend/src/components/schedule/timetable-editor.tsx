"use client";

import { roomName } from "@/lib/rooms";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Pencil, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ds/button";
import { Card, Notice } from "@/components/ds/surface";
import { LectureForm } from "@/components/schedule/lecture-form";
import { formatClock } from "@/lib/agenda";
import { count } from "@/lib/format-date";
import { clashOf, inputOf, readyToSave, slotProblem, slotsOf } from "@/lib/timetable";
import { cn } from "@/lib/utils";
import { WEEK_DAYS, type ScheduleSlot } from "@/store/scheduleStore";

export type EditorSource = "hand" | "read" | "saved";

const HEAD: Record<EditorSource, { title: string; text: string }> = {
  hand: { title: "اكتب جدولك", text: "محاضرة محاضرة. اسم المادة يكفي، وما يحتاج رمزها." },
  read: { title: "راجع اللي قريناه", text: "قارنه بجدولك، وصحّح اللي ما يطابق. ما ينحفظ إلا إذا حفظته." },
  saved: { title: "عدّل جدولك", text: "التعديل ما يمسح غيابك المسجّل." },
};

/** A timetable in hand: typed, read from a file, or the saved one. The same list and the same form for all three. */
export function TimetableEditor({ source, initial, courses, onSave, onCancel, onChange }: { source: EditorSource; initial: ScheduleSlot[]; courses: { code: string; name: string }[]; onSave: (slots: ScheduleSlot[]) => void; onCancel: () => void; /** Every change, so a half-typed week is not lost. */ onChange?: (slots: ScheduleSlot[]) => void }) {
  const [slots, setSlots] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(source === "hand");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: source === "hand" }), [source]);

  const change = (next: ScheduleSlot[]) => {
    setSlots(next);
    onChange?.(next);
  };
  const names = useMemo(() => [...new Set([...courses.map((c) => c.name), ...slots.map((s) => s.course_name)].filter(Boolean))], [courses, slots]);
  const known = useMemo(() => [...courses, ...slots.map((s) => ({ code: s.course_code, name: s.course_name })).filter((c) => c.code && c.name)], [courses, slots]);
  const unfinished = slots.filter((s) => slotProblem(s)).length;
  const rows = slots.map((slot, index) => ({ slot, index })).sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));
  // a day the reader could not make out comes first: it is what has to be put right
  const groups = [
    { name: "ما عرفنا يومها", rows: rows.filter((r) => !WEEK_DAYS.some((d) => d === r.slot.day)) },
    ...WEEK_DAYS.map((d) => ({ name: d as string, rows: rows.filter((r) => r.slot.day === d) })),
  ].filter((g) => g.rows.length > 0);

  const list = groups.length > 0 && (
    <div className="space-y-5" aria-live="polite">
      {groups.map((g) => (
        <section key={g.name} aria-label={g.name}>
          <h3 className="border-b border-line pb-2 font-bold">{g.name}</h3>
          <ul className="divide-y divide-line">
            {g.rows.map(({ slot, index }) =>
              editing === index ? (
                <li key={index} className="py-4">
                  <LectureForm
                    initial={inputOf(slot)}
                    courses={names}
                    onCancel={() => setEditing(null)}
                    onDone={(f) => {
                      // the code is kept unless the course itself was changed
                      const [next] = slotsOf(f, f.course === inputOf(slot).course ? [{ code: slot.course_code, name: f.course }] : known);
                      change(slots.map((s, i) => (i === index ? next : s)));
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <Row key={index} slot={slot} clash={clashOf(slots, index)} onEdit={() => setEditing(index)} onRemove={() => { setEditing(null); change(slots.filter((_, i) => i !== index)); }} />
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
  const add = adding ? (
    <LectureForm courses={names} onDone={(f) => change([...slots, ...slotsOf(f, known)])} onCancel={source === "hand" ? undefined : () => setAdding(false)} />
  ) : (
    <Button onClick={() => setAdding(true)} className="w-full sm:w-auto">ناقصة محاضرة؟ أضفها</Button>
  );

  return (
    <Card className="space-y-6 p-5 sm:p-6">
      <div>
        <h2 ref={title} tabIndex={-1} className="text-heading font-bold outline-none">{HEAD[source].title}</h2>
        <p className="mt-1 text-small text-ink-muted">{HEAD[source].text}</p>
      </div>
      {unfinished > 0 && (
        <Notice tone="warning">{unfinished === 1 ? "محاضرة وحدة ما وضحت لنا كلها. كمّلها أو احذفها." : `${count(unfinished, "محاضرة", "محاضرات", "محاضرتين")} ما وضحت لنا كلها. كمّلها أو احذفها.`}</Notice>
      )}
      <div className={cn("grid gap-6", source === "hand" && list && "lg:grid-cols-2")}>
        {source === "hand" ? <>{add}{list}</> : <>{list}{add}</>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button variant="primary" disabled={slots.length === 0 || unfinished > 0 || editing !== null} onClick={() => onSave(readyToSave(slots))} className="flex-1 sm:flex-none">
          احفظ الجدول
        </Button>
        <Button variant="quiet" onClick={onCancel}>إلغاء</Button>
        {slots.length > 0 && <span className="text-small text-ink-muted sm:ms-auto">{slots.length === 1 ? "محاضرة وحدة" : count(slots.length, "محاضرة", "محاضرات", "محاضرتين")}</span>}
      </div>
    </Card>
  );
}

function Row({ slot, clash, onEdit, onRemove }: { slot: ScheduleSlot; clash: ScheduleSlot | null; onEdit: () => void; onRemove: () => void }) {
  const problem = slotProblem(slot);
  const name = slot.course_name || slot.course_code || "بدون اسم";
  const place = [slot.building && `مبنى ${slot.building}`, slot.room && roomName(slot.room), slot.type === "عملي" && "عملي"].filter(Boolean).join("، ");
  return (
    <li className="flex items-start gap-2 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-small text-ink-muted">
          <span className="nums">{slot.start_time ? formatClock(slot.start_time) : "؟"} إلى {slot.end_time ? formatClock(slot.end_time) : "؟"}</span>
          {place && `، ${place}`}
        </p>
        {(problem || clash) && (
          <p className={cn("mt-0.5 flex items-center gap-1.5 text-small font-semibold", problem ? "text-danger-ink" : "text-warning-ink")}>
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {problem ?? `بنفس وقت ${clash?.course_name || clash?.course_code}`}
          </p>
        )}
      </div>
      <IconButton label={`عدّل ${name}، ${slot.day}`} onClick={onEdit}><Pencil aria-hidden /></IconButton>
      <IconButton label={`احذف ${name}، ${slot.day}`} onClick={onRemove}><Trash2 aria-hidden /></IconButton>
    </li>
  );
}
