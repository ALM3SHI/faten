"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Pencil, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { CourseLink } from "@/components/course/course-link";
import { Button as DsButton } from "@/components/ds/button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { absenceStatus, type AbsenceLevel, type TrackedCourse } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";

const LEVEL_UI: Record<AbsenceLevel, { label: string; tone: string; bar: string; Icon: typeof ShieldCheck }> = {
  safe: { label: "وضعك آمن", tone: "text-success-ink bg-success-soft border-success-line", bar: "bg-success-ink", Icon: ShieldCheck },
  warning: { label: "انتبه", tone: "text-warning-ink bg-warning-soft border-warning-line", bar: "bg-warning-ink", Icon: AlertTriangle },
  danger: { label: "آخر حد", tone: "text-warning-ink bg-warning-soft border-warning-line", bar: "bg-warning-ink", Icon: ShieldAlert },
  deprived: { label: "تجاوزت الحد — حرمان", tone: "text-danger-ink bg-danger-soft border-danger-line", bar: "bg-danger-ink", Icon: ShieldAlert },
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
  const [editingTotal, setEditingTotal] = useState(false);
  const [totalDraft, setTotalDraft] = useState("");

  const entries = record?.entries ?? [];
  const total = record?.totalOverride ?? estimated;
  const st = absenceStatus(entries, total);
  const ui = LEVEL_UI[st.level];
  const unexcusedFill = st.maxUnexcused ? Math.min(100, (st.unexcused / st.maxUnexcused) * 100) : 0;
  const totalFill = st.maxTotal ? Math.min(100, ((st.excused + st.unexcused) / st.maxTotal) * 100) : 0;

  return (
    <Card className="border border-line bg-surface shadow-card rounded-card p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        {titled ? (
          <div className="min-w-0">
            <div className="text-caption font-mono font-bold text-ink-muted">{course.code}</div>
            <h2 className="font-bold leading-snug">
              <CourseLink code={course.code}>{course.name}</CourseLink>
            </h2>
          </div>
        ) : (
          <h2 className="font-bold leading-snug">الغياب</h2>
        )}
        <span className={cn("shrink-0 text-caption font-bold px-2.5 py-1 rounded-control border flex items-center gap-1", ui.tone)}>
          <ui.Icon className="w-3.5 h-3.5" />
          {ui.label}
        </span>
      </div>

      <div className="text-small">
        {st.level === "deprived" ? (
          <p className="font-bold text-danger-ink">
            تجاوزت نسبة الغياب المسموحة. راجع أستاذ المقرر أو الكلية فوراً — رفع الحرمان ممكن بعذر مقبول إذا لم يقل حضورك عن 65%.
          </p>
        ) : (
          <p>
            يتبقى لك <b className="text-subheading">{st.remaining}</b> {st.remaining === 1 ? "غياب" : "غيابات"} بدون عذر قبل الحرمان.
          </p>
        )}
      </div>

      <div className="space-y-2.5">
        <Meter label="بدون عذر" value={st.unexcused} max={st.maxUnexcused} pct={unexcusedFill} bar={ui.bar} />
        <Meter label="المجموع (مع العذر)" value={st.excused + st.unexcused} max={st.maxTotal} pct={totalFill} bar={ui.bar} />
      </div>

      <div className="flex items-center gap-2 text-caption text-ink-muted">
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

      {/* date, then the two kinds side by side — no ragged wrap on a phone */}
      <div className="grid grid-cols-2 gap-2 pt-3 border-t border-line sm:grid-cols-[auto_1fr_1fr]">
        <Input
          type="date"
          value={date}
          max={todayIso()}
          onChange={(e) => setDate(e.target.value)}
          className="col-span-2 h-10 w-full rounded-control sm:col-span-1 sm:w-auto"
          aria-label="تاريخ الغياب"
        />
        <Button
          size="sm"
          className="h-10 rounded-control border border-danger-line bg-danger-soft hover:border-danger-ink text-danger-ink"
          onClick={() => date && addAbsence(course.code, date, false)}
        >
          + غياب بدون عذر
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-10 rounded-control border-line-strong"
          onClick={() => date && addAbsence(course.code, date, true)}
        >
          + غياب بعذر
        </Button>
      </div>

      {entries.length > 0 && (
        <div>
          <DsButton variant="bare"
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full flex items-center justify-between text-caption font-bold text-ink-muted hover:text-ink"
            aria-expanded={open}
          >
            السجل ({entries.length})
            <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
          </DsButton>
          {open && (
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

      {entries.length === 0 && (
        <p className="text-caption text-ink-muted flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-success-ink" /> ما سجّلت أي غياب في هذا المقرر.
        </p>
      )}
    </Card>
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
