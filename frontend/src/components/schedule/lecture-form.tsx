"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ds/button";
import { Field, Input } from "@/components/ds/field";
import { cn } from "@/lib/utils";
import { EMPTY_LECTURE, defaultEnd, lectureProblem, type LectureInput } from "@/lib/timetable";
import { WEEK_DAYS } from "@/store/scheduleStore";

const CHOICE = "min-h-11 rounded-control border px-1 text-small font-semibold motion-fast transition-colors";
const PICKED = "border-brand bg-brand text-on-brand";
const OPEN = "border-line-strong bg-surface text-ink hover:bg-surface-sunken";

/** One lecture, typed. A new one may fall on several days at once; the one being corrected has its own. */
export function LectureForm({ initial, courses, onDone, onCancel }: { initial?: LectureInput; /** Names already known, offered while typing. */ courses: string[]; onDone: (lecture: LectureInput) => void; onCancel?: () => void }) {
  const [f, setF] = useState<LectureInput>(initial ?? EMPTY_LECTURE);
  const [asked, setAsked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const set = (patch: Partial<LectureInput>) => setF((was) => ({ ...was, ...patch }));
  const problem = asked ? lectureProblem(f) : null;
  const errorOf = (field: string) => (problem?.field === field ? problem.text : undefined);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = lectureProblem(f);
    if (missing) {
      setAsked(true);
      form.current?.querySelector<HTMLElement>(`[data-ask="${missing.field}"]`)?.focus();
      return;
    }
    onDone(f);
    if (initial) return;
    // the next lecture is usually another course, at another hour, in the same building
    setF({ ...EMPTY_LECTURE, building: f.building });
    setAsked(false);
    form.current?.querySelector<HTMLElement>('[data-ask="course"]')?.focus();
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      <Field label="المادة" error={errorOf("course")}>
        <Input data-ask="course" list={`${id}-courses`} value={f.course} onChange={(e) => set({ course: e.target.value })} placeholder="مثال: مقدمة في البرمجة" maxLength={80} autoComplete="off" />
      </Field>
      <datalist id={`${id}-courses`}>{courses.map((c) => <option key={c} value={c} />)}</datalist>

      <div role="group" aria-labelledby={`${id}-days`} className="space-y-1.5">
        <p id={`${id}-days`} className="text-small font-semibold text-ink">
          {initial ? "اليوم" : "الأيام"} {!initial && <span className="font-normal text-ink-muted">(كل أيامها بنفس الوقت)</span>}
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {WEEK_DAYS.map((day, i) => {
            const on = f.days.includes(day);
            return (
              <Button
                key={day}
                variant="bare"
                data-ask={i === 0 ? "days" : undefined}
                aria-pressed={on}
                onClick={() => set({ days: initial ? [day] : on ? f.days.filter((d) => d !== day) : [...f.days, day] })}
                className={cn(CHOICE, on ? PICKED : OPEN)}
              >
                {day}
              </Button>
            );
          })}
        </div>
        {errorOf("days") && <p role="alert" className="text-small text-danger-ink">{errorOf("days")}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="من" error={errorOf("start")}>
          <Input
            data-ask="start"
            type="time"
            value={f.start}
            onChange={(e) => {
              const start = e.target.value;
              // follows the start until the student sets it themselves
              set({ start, ...((!f.end || f.end === defaultEnd(f.start)) && { end: defaultEnd(start) }) });
            }}
          />
        </Field>
        <Field label="إلى" error={errorOf("end")}>
          <Input data-ask="end" type="time" value={f.end} onChange={(e) => set({ end: e.target.value })} />
        </Field>
        <Field label="المبنى (اختياري)">
          <Input value={f.building} onChange={(e) => set({ building: e.target.value })} maxLength={30} autoComplete="off" />
        </Field>
        <Field label="القاعة (اختياري)">
          <Input value={f.room} onChange={(e) => set({ room: e.target.value })} maxLength={30} autoComplete="off" />
        </Field>
      </div>

      <div role="group" aria-label="نوعها" className="grid grid-cols-2 gap-2">
        {[false, true].map((lab) => (
          <Button key={String(lab)} variant="bare" aria-pressed={f.lab === lab} onClick={() => set({ lab })} className={cn(CHOICE, f.lab === lab ? PICKED : OPEN)}>
            {lab ? "عملي" : "نظري"}
          </Button>
        ))}
      </div>

      <div className="flex gap-2">
        <Button type="submit" variant={initial ? "primary" : "secondary"} className="flex-1">
          {initial ? "تم" : "أضف المحاضرة"}
        </Button>
        {onCancel && <Button variant="quiet" onClick={onCancel}>إلغاء</Button>}
      </div>
    </form>
  );
}
