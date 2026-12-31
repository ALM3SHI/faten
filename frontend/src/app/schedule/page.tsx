"use client";

/**
 * The timetable (/schedule). Three ways in, because not every student has the
 * university's PDF at hand: a photo, the PDF, or typing it. Whatever was read
 * is shown to the student first and saved only when they save it.
 */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus, Moon, PencilLine, Trash2, Upload } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button, buttonClass } from "@/components/ds/button";
import { FileDrop } from "@/components/ds/field";
import { Notice } from "@/components/ds/surface";
import { PAGE } from "@/components/ds/page";
import { Stage } from "@/components/look/stage";
import { TimetableEditor, type EditorSource } from "@/components/schedule/timetable-editor";
import { WeekGrid } from "@/components/schedule/week-grid";
import { getCurrentTerm } from "@/lib/academic-term";
import { fetchWithAuth } from "@/lib/api";
import { count, formatDayTime } from "@/lib/format-date";
import { buildScheduleIcs, downloadIcs } from "@/lib/ics";
import { ACCEPT, isPhoto, smallerPhoto, uploadProblem } from "@/lib/timetable";
import { toast } from "@/lib/toast";
import { lectureWhen, nextLecture } from "@/lib/today";
import { useCurrentCourses } from "@/lib/use-courses";
import { useLatch } from "@/lib/use-latch";
import { cn } from "@/lib/utils";
import { useScheduleStore, type ScheduleSlot } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

const PRAYER_PREF_KEY = "uqu_show_prayers";
/** A week half typed when the student left the page. Gone with the tab, and once it is saved. */
const DRAFT_KEY = "uqu_timetable_draft";

const DeskCanvas = dynamic(() => import("@/components/fennec/desk-canvas"), { ssr: false });
// Loaded only when the student asks to delete the schedule.
const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });

type Step =
  | { kind: "idle" }
  | { kind: "reading"; photo: boolean }
  | { kind: "edit"; source: EditorSource; slots: ScheduleSlot[] }
  | { kind: "error"; message: string }
  /** Just saved for the first time: what it gives, and what to give next. */
  | { kind: "welcome" };

function readDraft(): ScheduleSlot[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "[]");
    return Array.isArray(kept) ? (kept as ScheduleSlot[]) : [];
  } catch {
    return [];
  }
}
function keepDraft(slots: ScheduleSlot[]) {
  try {
    if (slots.length > 0) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(slots));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export default function SchedulePage() {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [replacing, setReplacing] = useState(false);
  const [showPrayers, setShowPrayers] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmMounted = useLatch(confirmDelete);
  const [clock, setClock] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the client's own time and choice, after the first paint
    setClock(new Date());
    try {
      setShowPrayers(localStorage.getItem(PRAYER_PREF_KEY) === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const schedule = useScheduleStore((s) => s.schedule);
  const lastUpdated = useScheduleStore((s) => s.lastUpdated);
  const setSchedule = useScheduleStore((s) => s.setSchedule);
  const clearSchedule = useScheduleStore((s) => s.clearSchedule);
  const hasRecord = useTranscriptStore((s) => s.completedCourses.length + s.currentCourses.length > 0);
  const courses = useCurrentCourses();
  const saved = schedule.length > 0;
  const coming = clock ? nextLecture(schedule, clock) : null;
  const byHand = () => setStep({ kind: "edit", source: "hand", slots: readDraft() });

  const togglePrayers = () => {
    setShowPrayers(!showPrayers);
    try {
      localStorage.setItem(PRAYER_PREF_KEY, showPrayers ? "0" : "1");
    } catch {
      /* storage unavailable */
    }
  };

  const read = async (picked: File) => {
    const problem = uploadProblem(picked);
    if (problem) return setStep({ kind: "error", message: problem });
    const photo = isPhoto(picked);
    setStep({ kind: "reading", photo });
    try {
      // The university's PDF cannot be read as text (its Arabic is broken), so
      // both it and a photo are looked at by the server's vision model.
      const form = new FormData();
      form.append("file", photo ? await smallerPhoto(picked) : picked);
      const data = await fetchWithAuth("/api/schedule/analyze-vision", { method: "POST", body: form });
      const slots: ScheduleSlot[] = Array.isArray(data?.schedule) ? data.schedule : [];
      setStep(
        slots.length > 0
          ? { kind: "edit", source: "read", slots }
          : { kind: "error", message: photo ? "ما طلع لنا جدول من الصورة. صوّره كامل ومن قريب، أو خذ لقطة شاشة." : "ما لقينا محاضرات بالملف. تأكد إنه جدولك." },
      );
    } catch (e) {
      console.error("Schedule vision error:", e);
      setStep({ kind: "error", message: (e instanceof Error && e.message) || "ما قدرنا نقرأ الجدول هالمرة. حاول مرة ثانية." });
    }
  };

  const save = (slots: ScheduleSlot[]) => {
    const first = !saved;
    setSchedule(slots);
    keepDraft([]);
    setReplacing(false);
    setStep({ kind: first ? "welcome" : "idle" });
    toast.success("حفظنا جدولك");
    window.scrollTo({ top: 0 });
  };

  const ways = (
    <div className="space-y-4">
      <div data-fennec="upload-schedule" className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <FileDrop title="صوّر جدولك أو ارفعه" hint="صورة أو لقطة شاشة أو PDF، لين 10 ميجابايت" accept={ACCEPT} onFile={(f) => void read(f)} />
        <Button variant="bare" onClick={byHand} className="flex flex-col items-center justify-center gap-2 rounded-card border border-line-strong bg-surface px-6 py-8 text-center motion-fast transition-colors hover:bg-surface-sunken">
          <PencilLine className="size-7 text-brand" aria-hidden />
          <span className="text-subheading font-semibold text-ink">اكتبه بيدك</span>
          <span className="text-small text-ink-muted">اسم المادة ويومها ووقتها</span>
        </Button>
      </div>
      <p className="px-1 text-small text-ink-muted">نقرأ الملف مرة وحدة بخدمة Google Gemini وما نحتفظ فيه. وتراجع اللي قريناه قبل ما ينحفظ.</p>
      {replacing && <Button variant="quiet" onClick={() => setReplacing(false)}>خلّ جدولي زي ما هو</Button>}
    </div>
  );

  return (
    <div className="ds-page min-h-screen bg-canvas pb-20 text-ink" dir="rtl">
      <Navbar />
      <main className={cn(PAGE, "space-y-6")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage
            art="schedule"
            title="الجدول"
            text={
              saved
                ? coming && clock
                  ? <>محاضرتك الجاية <b>{coming.slot.course_name || coming.slot.course_code}</b>، {lectureWhen(coming, clock)}{coming.slot.room && <>، قاعة <bdi className="whitespace-nowrap">{coming.slot.room}</bdi></>}.</>
                  : `${count(schedule.length, "محاضرة", "محاضرات", "محاضرتين")} في الأسبوع.`
                : "عطني جدولك، وأذكّرك بمحاضراتك وأحسب لك غيابك."
            }
          >
            {saved && step.kind === "idle" && !replacing && (
              <Button variant="picture" onClick={() => exportToCalendar(schedule)}>
                <CalendarPlus aria-hidden /> أضف لتقويم جوالي
              </Button>
            )}
          </Stage>
        </div>

        {step.kind === "reading" ? (
          <Reading photo={step.photo} />
        ) : step.kind === "edit" ? (
          <TimetableEditor
            source={step.source}
            initial={step.slots}
            courses={courses}
            onSave={save}
            onChange={step.source === "hand" ? keepDraft : undefined}
            onCancel={() => setStep({ kind: "idle" })}
          />
        ) : step.kind === "error" ? (
          <>
            <Notice tone="danger" title="ما قدرنا نقرأ الجدول">{step.message}</Notice>
            {ways}
          </>
        ) : !saved || replacing ? (
          ways
        ) : (
          <div className="space-y-6">
            {step.kind === "welcome" && (
              <section aria-labelledby="next-title" className="rounded-card border border-success-line bg-success-soft p-5">
                <h2 id="next-title" className="text-subheading font-bold">جدولك وصل</h2>
                <p className="mt-1 text-body">من الحين «اليوم» يقول لك محاضرتك الجاية، وتقدر تسجّل غيابك.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/dashboard" prefetch={false} className={buttonClass({ variant: "primary" })}>شوف يومك</Link>
                  <Link href="/profile#notifications" prefetch={false} className={buttonClass()}>ذكّرني قبل المحاضرة</Link>
                  {!hasRecord && <Link href="/transcript" prefetch={false} className={buttonClass({ variant: "quiet" })}>عندي سجل أكاديمي</Link>}
                </div>
              </section>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={togglePrayers} aria-pressed={showPrayers} className={cn("tap-area", showPrayers && "border-success-line text-success-ink")}>
                <Moon aria-hidden />
                {showPrayers ? "إخفاء أوقات الصلاة" : "أوقات الصلاة"}
              </Button>
              <Button size="sm" onClick={() => setStep({ kind: "edit", source: "saved", slots: schedule })} className="tap-area">
                <PencilLine aria-hidden />
                عدّل
              </Button>
              <Button size="sm" onClick={() => setReplacing(true)} className="tap-area">
                <Upload aria-hidden />
                جدول جديد
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setConfirmDelete(true)} className="tap-area text-danger-ink">
                <Trash2 aria-hidden />
                حذف
              </Button>
              <span className="text-caption text-ink-muted sm:ms-auto">
                {count(schedule.length, "محاضرة محفوظة", "محاضرات محفوظة", "محاضرتان محفوظتان")}{lastUpdated ? `، آخر تحديث ${formatDayTime(lastUpdated)}` : ""}
              </span>
            </div>

            <WeekGrid slots={schedule} showPrayers={showPrayers} next={coming?.slot ?? null} />
          </div>
        )}
        {confirmMounted && (
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="حذف الجدول"
            description="تحذف جدول محاضراتك المحفوظ؟ التذكيرات وحساب الغياب يعتمدون عليه."
            confirmLabel="حذف"
            destructive
            onConfirm={() => {
              setConfirmDelete(false);
              clearSchedule();
              setStep({ kind: "idle" });
            }}
          />
        )}
      </main>
    </div>
  );
}

/** فطن reads the file while the server does. */
function Reading({ photo }: { photo: boolean }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 rounded-card border border-line bg-surface px-6 py-10 text-center shadow-card">
      <div className="h-36">
        <DeskCanvas tool="leaf" done={0} size={132} />
      </div>
      <div>
        <h2 className="text-heading font-bold">أقرأ جدولك…</h2>
        <p className="mt-1 text-body text-ink-muted">{photo ? "أيامك وأوقاتك وقاعاتك من الصورة." : "أيامك وأوقاتك وقاعاتك."} تاخذ لين دقيقة.</p>
      </div>
    </div>
  );
}

function exportToCalendar(slots: ScheduleSlot[]) {
  const term = getCurrentTerm(new Date());
  if (!term || slots.length === 0) {
    toast.error("ما فيه جدول نصدّره.");
    return;
  }
  downloadIcs(buildScheduleIcs(slots, term), "faten-schedule.ics");
  toast.success("نزل الملف. افتحه وأضفه لتقويمك (آيفون: يضاف مباشرة · جوجل: من الإعدادات ← استيراد).");
}
