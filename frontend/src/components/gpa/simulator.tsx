"use client";

import { ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ds/button";
import { cn } from "@/lib/utils";
import { GRADE_POINTS, SELECTABLE_GRADES, gradeToneClass, MUTED_GRADE_TONE, type SelectableGrade } from "@/lib/grade-scale";
import { count } from "@/lib/format-date";

export type MockCourse = {
  id: string;
  code: string;
  name: string;
  credits: number;
  grade: SelectableGrade;
};


export type SimRow = {
  key: string;
  code: string;
  name: string;
  credits: number;
  grade: SelectableGrade;
  origin: "registered" | "mock";
};


/** The term's courses, under a line that keeps the answer in sight while the grades are changed. */
export function SimulatorSection({ subtitle, gpa, delta, children }: { subtitle: string; gpa: number; delta: number; children: React.ReactNode }) {
  const same = Math.abs(delta) < 0.005;
  return (
    <section aria-labelledby="sim-title" className="rounded-card border border-line bg-surface shadow-card">
      <div className="px-5 pt-5">
        <h2 id="sim-title" className="text-heading font-bold">وش تتوقع هالفصل؟</h2>
        <p className="text-small text-ink-muted">{subtitle}</p>
      </div>
      <div className="sticky top-16 z-10 border-b border-line bg-surface px-5 py-2.5">
        <p className="flex items-baseline gap-2" aria-live="polite">
          <span className="text-small text-ink-muted">معدلك يصير</span>
          <span className="nums text-title font-extrabold">{gpa.toFixed(2)}</span>
          <span dir="ltr" className={cn("nums text-small font-bold", same ? "text-ink-muted" : delta > 0 ? "text-success-ink" : "text-danger-ink")}>
            {same ? "=" : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(2)}`}
          </span>
        </p>
      </div>
      <div className="px-5 pb-5">{children}</div>
    </section>
  );
}

export function RegisteredCourseRow({ row, onGradeChange }: { row: SimRow; onGradeChange: (g: SelectableGrade) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-3.5">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold">{row.name}</p>
        <p className="text-caption text-ink-muted">
          <bdi dir="ltr">{row.code}</bdi>، {count(row.credits, "ساعة", "ساعات", "ساعتين")}
        </p>
      </div>
      <GradeChips name={row.name} value={row.grade} onChange={onGradeChange} />
    </div>
  );
}

/** Every grade in one press: no list to open, and the one chosen is seen among the others. */
function GradeChips({ name, value, onChange }: { name: string; value: SelectableGrade; onChange: (g: SelectableGrade) => void }) {
  return (
    <div data-fennec="grades" dir="ltr" role="radiogroup" aria-label={`التقدير المتوقع في ${name}`} className="grid w-full grid-cols-9 gap-1 sm:w-auto">
      {SELECTABLE_GRADES.map((g) => {
        const on = g === value;
        return (
          <Button
            key={g}
            variant="bare"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(g)}
            className={cn("focus-ring flex h-10 items-center justify-center rounded-control border text-small font-bold transition-colors sm:w-10", on ? cn(gradeToneClass(g, MUTED_GRADE_TONE), "border-2 border-current") : "border-line text-ink-muted hover:bg-surface-sunken hover:text-ink")}
          >
            {g}
          </Button>
        );
      })}
    </div>
  );
}

export function MockCourseRow({
  row,
  onChange,
  onRemove,
}: {
  row: SimRow;
  onChange: <K extends keyof MockCourse>(field: K, value: MockCourse[K]) => void;
  onRemove: () => void;
}) {
  return (
    <div className="group mt-3 grid grid-cols-12 items-center gap-3 rounded-control border border-warning-line bg-warning-soft p-3">
      <div className="col-span-12 sm:col-span-6 min-w-0 space-y-1">
        <input
          value={row.name === "مادة افتراضية" ? "" : row.name}
          onChange={(e) => onChange("name", e.target.value)}
          placeholder="اسم المادة الافتراضية"
          className="w-full bg-transparent outline-none text-small font-bold placeholder:text-ink-muted placeholder:font-normal"
        />
        <div className="flex items-center gap-2">
          <input
            value={row.code === "—" ? "" : row.code}
            onChange={(e) => onChange("code", e.target.value.toUpperCase())}
            placeholder="CODE"
            className="w-20 bg-surface-sunken rounded px-1.5 py-0.5 text-caption text-ink-muted outline-none focus:bg-surface-sunken"
          />
          <span className="text-caption font-bold px-1.5 py-0.5 rounded bg-warning-soft text-warning-ink border border-warning-line">
            افتراضية
          </span>
        </div>
      </div>
      <div className="col-span-4 sm:col-span-2 flex items-center gap-1.5">
        <input
          type="number"
          min={1}
          max={6}
          value={row.credits}
          onChange={(e) =>
            onChange(
              "credits",
              Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)),
            )
          }
          className="w-12 bg-surface-sunken rounded px-1.5 py-1 text-caption outline-none focus:bg-surface-sunken"
        />
        <span className="text-caption text-ink-muted">ساعة</span>
      </div>
      <div className="col-span-4 sm:col-span-2 text-caption text-ink-muted">
        {((GRADE_POINTS[row.grade] ?? 0) * row.credits).toFixed(2)} نقطة
      </div>
      <div className="col-span-4 sm:col-span-2 flex justify-end items-center gap-2">
        <GradePicker
          value={row.grade}
          onChange={(g) => onChange("grade", g)}
          tone={gradeToneClass(row.grade, MUTED_GRADE_TONE)}
        />
        <Button variant="bare"
          type="button"
          onClick={onRemove}
          aria-label="حذف المادة الافتراضية"
          className="text-ink-muted hover:text-danger-ink opacity-0 group-hover:opacity-100 transition-opacity p-1"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}


function GradePicker({
  value,
  onChange,
  tone,
}: {
  value: SelectableGrade;
  onChange: (g: SelectableGrade) => void;
  tone: string;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex items-center rounded-md border font-bold text-caption",
        tone,
      )}
    >
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SelectableGrade)}
        aria-label="التقدير المتوقع"
        className="appearance-none bg-transparent pr-2 pl-6 py-1 outline-none cursor-pointer"
      >
        {SELECTABLE_GRADES.map((g) => (
          <option key={g} value={g} className="bg-surface text-ink">
            {g}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3 h-3 absolute left-1.5 pointer-events-none opacity-70" />
    </div>
  );
}
