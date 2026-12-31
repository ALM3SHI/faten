"use client";

import { useState } from "react";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { CourseLink } from "@/components/course/course-link";
import { Button as DsButton } from "@/components/ds/button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { absenceStatus, type AbsenceLevel, type TrackedCourse } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";
import { count } from "@/lib/format-date";

const LEVEL_UI: Record<AbsenceLevel, { label: string; ink: string; bar: string }> = {
  safe: { label: "وضعك آمن", ink: "text-success-ink", bar: "bg-success-ink" },
  warning: { label: "انتبه", ink: "text-warning-ink", bar: "bg-warning-ink" },
  danger: { label: "آخر حد", ink: "text-danger-ink", bar: "bg-danger-ink" },
  deprived: { label: "حرمان", ink: "text-danger-ink", bar: "bg-danger-ink" },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const DATE_AR = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" });

function formatIso(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return DATE_AR.format(new Date(y, m - 1, d));
}

/** Absences of one course: the limit, the count and the log. `titled={false}` inside the course's own page. */
export function AttendanceCard({ course, estimated, titled = true }: { course: TrackedCourse; estimated: number; titled?: boolean }) {
  const record = useAttendanceStore((s) => s.courses[course.code]);
  const addAbsence = useAttendanceStore((s) => s.addAbsence);
  const removeAbsence = useAttendanceStore((s) => s.removeAbsence);
  const toggleExcused = useAttendanceStore((s) => s.toggleExcused);
  const setTotalOverride = useAttendanceStore((s) => s.setTotalOverride);

  const [date, setDate] = useState(todayIso);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingTotal, setEditingTotal] = useState(false);
  const [totalDraft, setTotalDraft] = useState("");

  const entries = record?.entries ?? [];
  const addOne = (excused: boolean) => {
    if (!date) return;
    addAbsence(course.code, date, excused);
    setAdding(false);
  };
  const total = record?.totalOverride ?? estimated;
  const st = absenceStatus(entries, total);
  const ui = LEVEL_UI[st.level];
  const unexcusedFill = st.maxUnexcused ? Math.min(100, (st.unexcused / st.maxUnexcused) * 100) : 0;
  const totalFill = st.maxTotal ? Math.min(100, ((st.excused + st.unexcused) / st.maxTotal) * 100) : 0;

  return (
    <Card data-fennec={st.level === "danger" || st.level === "deprived" ? "absence" : undefined} className={cn("gap-0 rounded-card border bg-surface px-5 py-4 shadow-none", st.level === "danger" || st.level === "deprived" ? "border-danger-line" : "border-line")}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-36 sm:basis-52">
          <h2 className="text-subheading font-bold">{titled ? <CourseLink code={course.code}>{course.name}</CourseLink> : "الغياب"}</h2>
          {st.level === "deprived" ? (
            <p className="mt-0.5 text-small font-semibold text-danger-ink">تجاوزت النسبة المسموحة. راجع أستاذ المقرر أو الكلية الحين. رفع الحرمان ممكن بعذر مقبول إذا ما قل حضورك عن 65%.</p>
          ) : (
            <p className={cn("mt-0.5 text-body", st.remaining === 0 && st.total > 0 && "font-semibold text-danger-ink")}>
              {st.remaining === 0 ? "ما بقى لك غياب بدون عذر" : <>باقي لك <b>{st.remaining === 1 ? "غياب واحد" : count(st.remaining, "غياب", "غيابات", "غيابين")}</b> بدون عذر</>}
            </p>
          )}
        </div>
        <Lanterns allowed={st.maxUnexcused} left={st.remaining} />
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <DsButton data-fennec="absence-add" size="sm" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
            سجّل غياب
          </DsButton>
          <DsButton size="sm" variant="quiet" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-ink-muted">
            {entries.length > 0 ? `السجل (${entries.length})` : "التفاصيل"}
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
          </DsButton>
        </div>
      </div>

      {adding && (
        <div className="mt-3 grid max-w-md grid-cols-2 gap-2 rounded-control bg-surface-sunken p-3">
          <Input
            type="date"
            value={date}
            max={todayIso()}
            onChange={(e) => setDate(e.target.value)}
            className="col-span-2 h-11 w-full rounded-control bg-surface"
            aria-label="تاريخ الغياب"
          />
          <DsButton variant="danger" onClick={() => addOne(false)}>بدون عذر</DsButton>
          <DsButton onClick={() => addOne(true)}>بعذر</DsButton>
        </div>
      )}

      {open && (
        <div className="mt-3 space-y-4 border-t border-line pt-4">
          <div className="space-y-2.5">
            <Meter label="بدون عذر" value={st.unexcused} max={st.maxUnexcused} pct={unexcusedFill} bar={ui.bar} />
            <Meter label="المجموع (مع العذر)" value={st.excused + st.unexcused} max={st.maxTotal} pct={totalFill} bar={ui.bar} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
        {editingTotal ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(totalDraft, 10);
              setTotalOverride(course.code, Number.isFinite(n) ? n : null);
              setEditingTotal(false);
            }}
          >
            <span>عدد المحاضرات في الفصل:</span>
            <Input
              type="number"
              min={1}
              max={200}
              value={totalDraft}
              onChange={(e) => setTotalDraft(e.target.value)}
              className="h-8 w-20 rounded-control"
              autoFocus
            />
            <Button type="submit" size="sm" className="h-8 rounded-control bg-brand hover:bg-brand-hover text-on-brand">حفظ</Button>
            {record?.totalOverride != null && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 rounded-control"
                onClick={() => {
                  setTotalOverride(course.code, null);
                  setEditingTotal(false);
                }}
              >
                استخدم التقدير
              </Button>
            )}
          </form>
        ) : (
          <>
            <span>
              عدد المحاضرات في الفصل: <b className="text-ink">{total}</b>
              {record?.totalOverride == null && " (تقدير من جدولك)"}
            </span>
            <DsButton variant="bare"
              type="button"
              className="tap-area inline-flex items-center gap-1 text-info-ink font-bold hover:underline"
              onClick={() => {
                setTotalDraft(String(total));
                setEditingTotal(true);
              }}
            >
              <Pencil className="w-3 h-3" /> تعديل
            </DsButton>
          </>
        )}
          </div>
          {entries.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {entries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 text-caption rounded-control bg-surface-sunken px-3 py-2">
                  <span>{formatIso(e.date)}</span>
                  <span className="flex items-center gap-1">
                    <DsButton variant="bare"
                      type="button"
                      onClick={() => toggleExcused(course.code, e.id)}
                      className={cn(
                        "px-2 py-0.5 rounded-md border font-bold",
                        e.excused
                          ? "border-info-line text-info-ink bg-info-soft"
                          : "border-danger-line text-danger-ink bg-danger-soft",
                      )}
                      title="تبديل نوع الغياب"
                    >
                      {e.excused ? "بعذر" : "بدون عذر"}
                    </DsButton>
                    <DsButton variant="bare"
                      type="button"
                      onClick={() => removeAbsence(course.code, e.id)}
                      className="p-1 rounded-md text-ink-muted hover:text-danger-ink"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </DsButton>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

/** What is left, at a glance: a lantern for every absence allowed, lit for each one that is still left (excused ones count to their own limit, so they can put them out too). */
function Lanterns({ allowed, left }: { allowed: number; left: number }) {
  if (allowed < 1 || allowed > 12) return null;
  return (
    <div className="flex flex-wrap gap-1.5" aria-hidden>
      {Array.from({ length: allowed }, (_, i) => {
        const lit = i < left;
        return (
          <svg key={i} viewBox="0 0 20 28" className={cn("h-9 w-6 transition-colors", lit ? "text-lamp" : "text-line-strong")}>
            <path d="M6 7c0-5 8-5 8 0" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5 7h10l1.5 3h-13z" fill="currentColor" />
            <path d="M4.500 10h11l-1 12h-9z" fill="currentColor" opacity={lit ? 0.28 : 0.12} />
            {lit && <path d="M10 12.500c2.200 2.600 2.600 4 2.600 5a2.600 2.600 0 0 1-5.200 0c0-1 .4-2.400 2.600-5z" fill="currentColor" />}
            <path d="M4 22h12v3H4z" fill="currentColor" />
          </svg>
        );
      })}
    </div>
  );
}

function Meter({ label, value, max, pct, bar }: { label: string; value: number; max: number; pct: number; bar: string }) {
  return (
    <div>
      <div className="flex justify-between text-caption mb-1">
        <span className="text-ink-muted font-medium">{label}</span>
        {/* «0 من 2»: a slash between numbers reads backwards in Arabic («2 / 0») */}
        <span className="nums font-bold">
          {value} <span className="font-normal text-ink-muted">من</span> {max}
        </span>
      </div>
      <div className="h-2 rounded-full bg-surface-sunken overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
