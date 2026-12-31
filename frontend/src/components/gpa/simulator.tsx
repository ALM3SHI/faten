"use client";

import { Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ds/button";
import { Input } from "@/components/ui/input";
import { count } from "@/lib/format-date";
import { GRADE_POINTS, MUTED_GRADE_TONE, SELECTABLE_GRADES, gradeToneClass, type SelectableGrade } from "@/lib/grade-scale";
import { seenChange, verdictOn, type Standing } from "@/lib/reach";
import { cn } from "@/lib/utils";

export interface SimRow {
  key: string;
  code: string;
  name: string;
  credits: number;
  /** null until the student picks one: the course then changes nothing. */
  grade: SelectableGrade | null;
  origin: "registered" | "mock";
}

const points = (g: SelectableGrade) => GRADE_POINTS[g] ?? 0;

/** The grade a step up from the one picked; before one is picked, the first that would lift the GPA. */
export function stepUp(grade: SelectableGrade | null, gpa: number): SelectableGrade | null {
  if (grade) return SELECTABLE_GRADES[SELECTABLE_GRADES.indexOf(grade) - 1] ?? null;
  return [...SELECTABLE_GRADES].reverse().find((g) => points(g) > gpa) ?? null;
}

/** What the rest of the plan asks for after these grades, in one line. */
function afterwards(tried: Standing, target: number): string {
  const v = verdictOn(tried, target);
  const t = target.toFixed(2);
  if (v.kind === "reach") return `وبعدها تحتاج متوسط ${v.need.toFixed(2)} لين تتخرج بـ ${t}.`;
  if (v.kind === "far") return `بعدها هدفك ${t} ما يلحق. أعلى شي ${v.best.toFixed(2)}.`;
  if (v.kind === "there") return v.keep !== null ? `كذا وصلت هدفك ${t}. يكفيك بعدها متوسط ${v.keep.toFixed(2)}.` : `كذا هدفك ${t} محفوظ لك.`;
  if (v.kind === "done") return "وتخلّص ساعات خطتك.";
  return "";
}

/** The term's courses, under a line that keeps the answer in sight while the grades are changed. */
export function SimulatorSection({ subtitle, now, tried, low, high, target, touched, onReset, children }: { subtitle: string; now: Standing; tried: Standing; /** The GPA if every course failed, and if every one was an A+. */ low: number; high: number; target: number; touched: boolean; onReset: () => void; children: React.ReactNode }) {
  const delta = seenChange(now.gpa, tried.gpa);
  const same = Math.abs(delta) < 0.005;
  const then = afterwards(tried, target);
  const at = (g: number) => `${high > low ? Math.max(0, Math.min(100, ((g - low) / (high - low)) * 100)) : 50}%`;
  return (
    <section aria-labelledby="sim-title" className="rounded-card border border-line bg-surface shadow-card">
      <div className="px-5 pt-5">
        <h2 id="sim-title" className="text-heading font-bold">وش تتوقع هالفصل؟</h2>
        <p className="text-small text-ink-muted">{subtitle}</p>
      </div>
      <div className="sticky top-16 z-10 border-b border-line bg-surface px-5 pt-2 pb-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p className="flex items-baseline gap-2" aria-live="polite">
            <span className="text-small text-ink-muted">معدلك يصير</span>
            <span className="nums text-title font-extrabold">{tried.gpa > 0 ? tried.gpa.toFixed(2) : "—"}</span>
            {now.gpa > 0 && (
              <span dir="ltr" className={cn("nums text-small font-bold", same ? "text-ink-muted" : delta > 0 ? "text-success-ink" : "text-danger-ink")}>
                {same ? "=" : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(2)}`}
              </span>
            )}
          </p>
          {touched && <Button variant="quiet" onClick={onReset} className="-me-3 text-small">من جديد</Button>}
        </div>
        {high > low && (
          <div className="flex items-center gap-2.5 text-caption text-ink-muted" role="img" aria-label={`هذا الفصل يقدر يحط معدلك بين ${low.toFixed(2)} و${high.toFixed(2)}`}>
            <span className="nums">{low.toFixed(2)}</span>
            <span className="relative h-2 flex-1 rounded-full bg-surface-sunken">
              {now.gpa > 0 && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink-muted" style={{ insetInlineStart: at(now.gpa) }} />}
              <span className="absolute top-1/2 size-4 translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand shadow-card transition-[inset-inline-start] duration-300 motion-reduce:transition-none" style={{ insetInlineStart: at(tried.gpa) }} />
            </span>
            <span className="nums">{high.toFixed(2)}</span>
          </div>
        )}
        {then && <p className="mt-1.5 text-small">{then}</p>}
      </div>
      <div className="px-5 pb-5">{children}</div>
    </section>
  );
}

/** What one grade better does to the GPA that shows at the top. */
function Lift({ row, now, tried }: { row: SimRow; now: Standing; tried: Standing }) {
  const up = stepUp(row.grade, now.gpa);
  if (!up) return <p className="text-small text-ink-muted">أعلى درجة.</p>;
  const today = row.grade ? points(row.grade) : now.graded ? now.points / now.graded : 0;
  const by = tried.graded ? seenChange(tried.gpa, (tried.points + (points(up) - today) * row.credits) / tried.graded) : points(up);
  return (
    <p className="text-small text-ink-muted">
      {row.grade ? "لو صارت" : "لو جبت"} <bdi dir="ltr" className="font-semibold text-ink">{up}</bdi>: {by < 0.005 ? "ترفعك أقل من 0.01" : <>ترفعك <span className="nums">{by.toFixed(2)}</span></>}
    </p>
  );
}

export function RegisteredCourseRow({ row, now, tried, onGradeChange }: { row: SimRow; now: Standing; tried: Standing; onGradeChange: (g: SelectableGrade) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-b border-line py-4">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold">{row.name}</p>
        <p className="text-caption text-ink-muted">
          <bdi dir="ltr">{row.code}</bdi>، {count(row.credits, "ساعة", "ساعات", "ساعتين")}
        </p>
        <Lift row={row} now={now} tried={tried} />
      </div>
      <GradeChips name={row.name} value={row.grade} onChange={onGradeChange} />
    </div>
  );
}

/** Every grade in one press: no list to open, and the one chosen is seen among the others. Two rows on a phone, so each is wide enough for a thumb. */
function GradeChips({ name, value, onChange }: { name: string; value: SelectableGrade | null; onChange: (g: SelectableGrade) => void }) {
  return (
    <div data-fennec="grades" dir="ltr" role="radiogroup" aria-label={`التقدير المتوقع في ${name}`} className="grid w-full grid-cols-5 gap-1.5 md:w-auto md:grid-cols-9 md:gap-1">
      {SELECTABLE_GRADES.map((g) => {
        const on = g === value;
        return (
          <Button
            key={g}
            variant="bare"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(g)}
            className={cn("flex h-11 items-center justify-center rounded-control border text-small font-bold transition-colors md:w-11", on ? cn(gradeToneClass(g, MUTED_GRADE_TONE), "border-2 border-current") : "border-line text-ink-muted hover:bg-surface-sunken hover:text-ink")}
          >
            {g}
          </Button>
        );
      })}
    </div>
  );
}

export function MockCourseRow({ row, now, tried, onChange, onRemove }: { row: SimRow; now: Standing; tried: Standing; onChange: (change: Partial<Pick<SimRow, "name" | "credits" | "grade">>) => void; onRemove: () => void }) {
  return (
    <div className="mt-4 space-y-3 rounded-card border border-dashed border-line-strong p-4">
      <div className="flex items-end gap-2.5">
        <label className="min-w-0 flex-1 text-caption text-ink-muted">
          مادة افتراضية
          <Input value={row.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="اسمها، لو تبي" className="mt-1 text-ink" />
        </label>
        <label className="w-20 text-caption text-ink-muted">
          الساعات
          <Input type="number" inputMode="numeric" min={1} max={6} value={row.credits} onChange={(e) => onChange({ credits: Math.max(1, Math.min(6, Number.parseInt(e.target.value, 10) || 1)) })} className="nums mt-1 text-ink" />
        </label>
        <IconButton label="حذف المادة الافتراضية" onClick={onRemove}><Trash2 aria-hidden /></IconButton>
      </div>
      <GradeChips name={row.name || "المادة الافتراضية"} value={row.grade} onChange={(grade) => onChange({ grade })} />
      <Lift row={row} now={now} tried={tried} />
    </div>
  );
}
