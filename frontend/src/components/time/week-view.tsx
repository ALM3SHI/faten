"use client";

/**
 * «وقتي» — the student's week, told as a story: the study plan, the
 * timetable, exams and absences on one page (it used to be two: «وقتي»
 * and «خطة المذاكرة»; /plan now opens this page).
 *
 *   • The week strip: seven days side by side on one clock, so what is seen
 *     is where the free time is. Lectures quiet, study in the brand colour
 *     (full when done), an exam impossible to miss. A day opens under it.
 *   • The day (day-list.tsx, the same list as «اليوم»): its lectures, exams,
 *     sessions, prayers and free time, and what still needs an hour.
 *   • Beside it: study time per course (a course with no session stands
 *     out), the registered appointments, and how the plan was built
 *     (the AI's overview + the preferences it used, editable here).
 *
 * Lectures carry the «غبت» toggle and the room link; the detail pages
 * (timetable, exams, absences, focus) are listed at the top on phones.
 *
 * Generation, editing and conflict checks are the same as before
 * (store/planStore.ts, lib/plan-task-conflicts.ts); only the page changed.
 */

import { useMemo, useState } from "react";
import { CourseLink } from "@/components/course/course-link";
import { Button } from "@/components/ds/button";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CalendarPlus, Pencil, Plus, RefreshCw, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FennecHome } from "@/components/fennec/home";
import { DayList } from "@/components/time/day-list";
import { QuickTools } from "@/components/time/parts";
import { WeekStrip } from "@/components/time/week-strip";
import dynamic from "next/dynamic";
import { useLatch } from "@/lib/use-latch";

// Loads the first time «تفضيلات الخطة» opens, not with the week.
const StudySessionDialog = dynamic(() => import("@/components/plan/StudySessionDialog").then((m) => m.StudySessionDialog), { ssr: false });
const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });
const BuildPanel = dynamic(() => import("@/components/time/build-week").then((m) => m.BuildPanel), { ssr: false });
const Building = dynamic(() => import("@/components/time/build-week").then((m) => m.Building), { ssr: false });
const MissedDialog = dynamic(() => import("@/components/time/missed-dialog").then((m) => m.MissedDialog), { ssr: false });
const SmartPreferencesModal = dynamic(() => import("@/components/profile/SmartPreferencesModal").then((m) => m.SmartPreferencesModal), { ssr: false });
import { strategyLabelAr } from "@/components/profile/preferenceOptions";
import { AR_WEEKDAYS } from "@/lib/academic-term";
import { buildAgenda, formatClock, isAppointment, isOpen, weekDates, type AgendaItem } from "@/lib/agenda";
import { dayKey } from "@/lib/exams";
import { useNow } from "@/lib/use-now";
import { validatePlanTaskPlacement } from "@/lib/plan-task-conflicts";
import { courseShares, weekPlan } from "@/lib/plan-week";
import { lengthInWords, missedSessions } from "@/lib/due";
import { count } from "@/lib/format-date";
import { prayerTimesFor } from "@/lib/prayer-times";
import { reviewsOf } from "@/lib/study-plan";
import { DAY_OFF_INDEX, useAgendaInput } from "@/lib/use-study-plan";
import { toast } from "@/lib/toast";
import { useHydrated } from "@/lib/use-hydrated";
import { parseDay } from "@/lib/day";
import { cn } from "@/lib/utils";
import { usePlanStore, taskKey, type GeneratePlanPayload, type PlanTask } from "@/store/planStore";
import { useProfileStore } from "@/store/profileStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { termCourses } from "@/lib/courses";
import { useTranscriptStore } from "@/store/transcriptStore";
import { useSoon } from "@/lib/use-soon";

const PEAK_LABEL: Record<string, string> = { morning: "الصباح", afternoon: "العصر والمساء", night: "الليل" };
const TYPE_LABEL: Record<string, string> = { study: "مذاكرة", exam: "اختبار", quiz: "كويز", assignment: "واجب", project: "مشروع", other: "موعد" };

export function WeekView() {
  const mounted = useHydrated();
  if (!mounted) {
    return (
      <div className="space-y-5" aria-busy="true">
        <div className="h-10 w-48 rounded-control bg-surface-sunken animate-pulse" />
        <div className="h-52 rounded-card bg-surface-sunken animate-pulse" />
        <div className="h-72 rounded-card bg-surface-sunken animate-pulse" />
      </div>
    );
  }
  return <WithDay />;
}

/**
 * «?day=0..6» opens a given day (the home page's week strip links here).
 * Read through useSearchParams so an in-app navigation updates it too; the
 * key remounts the view on a new day so the selection starts from it.
 */
function WithDay() {
  const raw = useSearchParams().get("day");
  const d = raw === null ? NaN : Number(raw);
  const initialDay = Number.isInteger(d) && d >= 0 && d <= 6 ? d : null;
  return <PlanReady key={initialDay ?? "today"} initialDay={initialDay} />;
}

/** What the first presses here open. */
const SOON = [() => import("@/components/plan/StudySessionDialog"), () => import("@/components/time/missed-dialog"), () => import("@/components/confirm-dialog"), () => import("@/components/profile/SmartPreferencesModal"), () => import("@/components/time/place-dialog")];

function PlanReady({ initialDay }: { initialDay: number | null }) {
  useSoon(SOON);
  const router = useRouter();
  const clock = useNow();
  const now = useMemo(() => clock ?? new Date(), [clock]);
  const today = dayKey(now);
  // the week changes only with the day
  const days = useMemo(() => weekDates(parseDay(today)), [today]);
  const [selected, setSelected] = useState(initialDay ?? now.getDay());

  // ── stores ──────────────────────────────────────────────────────────
  const registered = useTranscriptStore((s) => s.currentCourses);
  const hasGradedRecord = useTranscriptStore((s) => s.completedCourses.length > 0);
  const studentName = useTranscriptStore((s) => s.name || s.nameEn);
  const recordGpa = useTranscriptStore((s) => s.gpa);
  const schedule = useScheduleStore((s) => s.schedule);
  // a timetable alone is enough: its courses are this term's
  const currentCourses = useMemo(() => termCourses(schedule, registered), [schedule, registered]);
  const basic = useProfileStore((s) => s.basic);
  const goals = useProfileStore((s) => s.goals);
  const preferences = useProfileStore((s) => s.preferences);
  const setPreferences = useProfileStore((s) => s.setPreferences);
  const plan = usePlanStore((s) => s.plan);
  const generatedAt = usePlanStore((s) => s.generatedAt);
  const isGenerating = usePlanStore((s) => s.isGenerating);
  const error = usePlanStore((s) => s.error);
  const completed = usePlanStore((s) => s.completed);
  const generatePlan = usePlanStore((s) => s.generatePlan);
  const addTask = usePlanStore((s) => s.addTask);
  const updateTask = usePlanStore((s) => s.updateTask);
  const removeTask = usePlanStore((s) => s.removeTask);
  const clearError = usePlanStore((s) => s.clearError);

  // ── dialogs ─────────────────────────────────────────────────────────
  const [dialog, setDialog] = useState<{ mode: "add" | "edit"; task?: PlanTask; key?: string; prefill?: { courseCode?: string; suggestedDay?: string } } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ key: string; title: string } | null>(null);
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [missedOpen, setMissedOpen] = useState(false);
  const missedMounted = useLatch(missedOpen);
  const prefsMounted = useLatch(prefsOpen);
  const dialogMounted = useLatch(dialog !== null);

  // ── derived ─────────────────────────────────────────────────────────
  const tasks = useMemo(() => plan?.tasks ?? [], [plan]);
  const input = useAgendaInput();
  const reviews = useMemo(() => reviewsOf(input.reviews, days), [input.reviews, days]);
  const week = useMemo(() => weekPlan(days, input), [days, input]);
  // today's own are in the day's list, where they can still be done
  const missed = useMemo(() => missedSessions(now, input).filter((d) => d.date !== today).length, [now, input, today]);
  const courses = useMemo(() => currentCourses.map((c) => ({ code: c.code, name: c.nameAr || c.nameEn || c.code })), [currentCourses]);
  const shares = useMemo(() => courseShares(courses, tasks, completed, reviews), [courses, tasks, completed, reviews]);
  const appointments = useMemo(
    () => tasks.filter(isAppointment).sort((a, b) => (a.targetDate! + a.suggestedTime).localeCompare(b.targetDate! + b.suggestedTime)),
    [tasks],
  );

  const date = days[selected];
  const dayItems = useMemo(
    () => buildAgenda(date, { ...input, prayers: prayerTimesFor(date, ["dhuhr", "asr", "maghrib", "isha"]) }),
    [date, input],
  );

  const totals = week.reduce(
    (acc, d) => ({
      sessions: acc.sessions + d.load.sessions.length,
      done: acc.done + d.load.sessions.filter((s) => s.done).length,
      min: acc.min + d.load.studyMin,
      doneMin: acc.doneMin + d.load.doneMin,
    }),
    { sessions: 0, done: 0, min: 0, doneMin: 0 },
  );

  // ── actions ─────────────────────────────────────────────────────────
  const build = async () => {
    setConfirmRebuild(false);
    const payload: GeneratePlanPayload = {
      courses: currentCourses.map((c) => ({
        code: c.code,
        name: c.nameAr || c.nameEn || c.code,
        creditHours: c.creditHours || 3,
        difficulty: c.difficulty ?? null,
      })),
      schedule: schedule.map((s) => ({
        day: String(s.day),
        start_time: s.start_time,
        end_time: s.end_time,
        course_code: s.course_code || null,
        course_name: s.course_name || null,
        type: typeof s.type === "string" ? s.type : null,
      })),
      preferences: {
        learningStyle: preferences.learningStyle,
        energyPeak: preferences.energyPeak,
        taskStrategy: preferences.taskStrategy,
        pomodoroFocus: preferences.pomodoroFocus,
        pomodoroShortBreak: preferences.pomodoroShortBreak,
        pomodoroLongBreak: preferences.pomodoroLongBreak,
        dayOff: preferences.dayOff,
      },
      studentName: studentName || basic.name || null,
      currentGpa: recordGpa || goals.currentGpa || null,
      targetGpa: goals.targetGpa || null,
    };
    await generatePlan(payload);
    if (!usePlanStore.getState().error) toast.success("جهزت خطة الأسبوع");
  };

  const submit = (task: PlanTask) => {
    if (!dialog) return;
    const err = validatePlanTaskPlacement({
      task,
      lectures: schedule,
      existingTasks: tasks,
      excludeTaskKey: dialog.mode === "edit" ? dialog.key : undefined,
    });
    if (err) {
      toast.error(err);
      return;
    }
    if (dialog.mode === "add") {
      addTask(task);
      toast.success(task.targetDate ? "سجّلت الموعد" : "أضفت الجلسة");
    } else if (dialog.key) {
      updateTask(dialog.key, task);
      toast.success("حدّثت الجلسة");
    }
    setDialog(null);
  };

  const edit = (task: PlanTask) => setDialog({ mode: "edit", task, key: taskKey(task) });
  const askDelete = (task: PlanTask) => setDeleteTarget({ key: taskKey(task), title: task.title });

  const dayOffIdx = DAY_OFF_INDEX[preferences.dayOff] ?? -1;

  return (
    <div className="space-y-6">
      {/* ── title and the week in one sentence ─────────────────────── */}
      <header className="relative flex flex-wrap items-end justify-between gap-4">
        {/* his place: between the title and the buttons on a wide window, beside the buttons on a phone */}
        <div className="pointer-events-none absolute inset-x-0 -bottom-6 hidden lg:block"><FennecHome from={0.34} to={0.5} /></div>
        <div className="pointer-events-none absolute inset-x-0 -bottom-6 sm:hidden"><FennecHome from={0.12} to={0.14} /></div>
        <div className="min-w-0">
          <PageTitle />
          {/* Before the first plan the build panel explains the page; no need to say it twice. */}
          {(plan || reviews.length > 0) && (
            <div className="mt-2 text-body text-ink-muted">
              {totals.sessions > 0 ? (
                <>
                  <p className="nums">
                    أنجزت <b className="text-ink">{totals.done}</b> من <b className="text-ink">{totals.sessions}</b> {count(totals.sessions, "جلسة", "جلسات", "جلستين").replace(/^\d+ /, "")} هذا الأسبوع، {totals.doneMin > 0 && `${lengthInWords(totals.doneMin)} من `}{lengthInWords(totals.min)}
                  </p>
                  <span className="mt-2 block h-2 w-64 max-w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                    <span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(totals.done / totals.sessions) * 100}%` }} />
                  </span>
                  {missed > 0 && (
                    <Button variant="bare" type="button" onClick={() => setMissedOpen(true)} className="focus-ring tap-area mt-2 rounded-control text-small font-bold text-warning-ink hover:underline">
                      فاتتك {missed === 1 ? "جلسة" : count(missed, "جلسة", "جلسات", "جلستين")}، رتّبها
                    </Button>
                  )}
                </>
              ) : (
                "ما فيه جلسات هذا الأسبوع. أضف جلسة أو أعد بناء الأسبوع."
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <AddMenu
            onSession={() => setDialog({ mode: "add", prefill: { suggestedDay: AR_WEEKDAYS[selected] } })}
            onAppointment={() => setDialog({ mode: "add" })}
            onGo={(href) => router.push(href)}
          />
          {plan && (
            <Button data-fennec="rebuild" variant="bare"
              type="button"
              onClick={() => setConfirmRebuild(true)}
              disabled={isGenerating}
              className="h-11 px-4 key rounded-control border border-line-strong bg-surface font-bold inline-flex items-center gap-1.5 hover:bg-surface-sunken disabled:opacity-60"
            >
              <RefreshCw className={cn("w-4 h-4", isGenerating && "motion-safe:animate-spin")} aria-hidden />
              أعد بناء الأسبوع
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-card border border-danger-line bg-danger-soft p-4 text-small text-danger-ink">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden />
          <p className="flex-1 leading-6">{error}</p>
          <Button variant="bare" type="button" onClick={clearError} className="text-caption font-bold shrink-0 hover:underline">
            إخفاء
          </Button>
        </div>
      )}

      <QuickTools />

      {isGenerating ? (
        <Building />
      ) : (
        !plan && (
          <BuildPanel
            hasGradedRecord={hasGradedRecord}
            courseCount={currentCourses.length}
            hasSchedule={schedule.length > 0}
            peak={PEAK_LABEL[preferences.energyPeak] ?? preferences.energyPeak}
            focus={preferences.pomodoroFocus}
            dayOff={dayOffIdx >= 0 ? AR_WEEKDAYS[dayOffIdx] : null}
            onEditPrefs={() => setPrefsOpen(true)}
            onBuild={build}
          />
        )
      )}

      {/* ── the week strip ─────────────────────────────────────────── */}
      <WeekStrip
        days={days}
        week={week}
        selected={selected}
        today={now.getDay()}
        dayOff={dayOffIdx}
        onSelect={setSelected}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <DayView
          date={date}
          now={now}
          isDayOff={selected === dayOffIdx}
          summary={plan?.dailySummary?.find((d) => d.day?.includes(AR_WEEKDAYS[selected]))?.summary}
          items={dayItems}
          onEdit={edit}
          onDelete={askDelete}
          onAdd={() => setDialog({ mode: "add", prefill: { suggestedDay: AR_WEEKDAYS[selected] } })}
        />

        <div className="space-y-6 min-w-0">
          {plan && (
            <CourseBalance
              shares={shares}
              onAdd={(code) => setDialog({ mode: "add", prefill: { courseCode: code } })}
            />
          )}
          <Appointments
            items={appointments}
            today={today}
            onAdd={() => setDialog({ mode: "add" })}
            onEdit={edit}
            onDelete={askDelete}
          />
          {plan && (
            <AboutPlan
              overview={plan.overview}
              generatedAt={generatedAt}
              peak={PEAK_LABEL[preferences.energyPeak] ?? preferences.energyPeak}
              strategy={strategyLabelAr(preferences.taskStrategy)}
              focus={preferences.pomodoroFocus}
              dayOff={dayOffIdx >= 0 ? AR_WEEKDAYS[dayOffIdx] : "بدون"}
              onEditPrefs={() => setPrefsOpen(true)}
            />
          )}
        </div>
      </div>

      {dialogMounted && (
        <StudySessionDialog
          open={dialog !== null}
          onOpenChange={(o) => !o && setDialog(null)}
          mode={dialog?.mode ?? "add"}
          initialTask={dialog?.task}
          prefill={dialog?.prefill}
          courses={currentCourses}
          onSubmit={submit}
        />
      )}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="حذف الجلسة"
        description={deleteTarget ? `تحذف «${deleteTarget.title}» من خطتك؟ ما تقدر تتراجع.` : ""}
        confirmLabel="حذف"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          removeTask(deleteTarget.key);
          toast.success("حذفت الجلسة");
          setDeleteTarget(null);
        }}
      />
      <ConfirmDialog
        open={confirmRebuild}
        onOpenChange={setConfirmRebuild}
        title="أعد بناء الأسبوع"
        description="نوزّع الجلسات من جديد: اللي ما خلصتها نعيد جدولتها، ومواعيدك المسجّلة تبقى كما هي. علامات الإنجاز على الجلسات الحالية تنمسح."
        confirmLabel="أعد البناء"
        onConfirm={() => void build()}
      />
      {missedMounted && <MissedDialog open={missedOpen} onOpenChange={setMissedOpen} />}
      {prefsMounted && (
        <SmartPreferencesModal
          isOpen={prefsOpen}
          onClose={() => setPrefsOpen(false)}
          preferences={preferences}
          onPreferencesChange={setPreferences}
        />
      )}
    </div>
  );
}

function PageTitle() {
  return <h1 className="text-title md:text-4xl font-bold tracking-tight">وقتي</h1>;
}

function AddMenu({ onSession, onAppointment, onGo }: { onSession: () => void; onAppointment: () => void; onGo: (href: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="إضافة"
        className="inline-flex h-11 items-center gap-1.5 rounded-control bg-brand px-4 font-semibold text-on-brand hover:bg-brand-hover focus-ring"
      >
        <Plus className="w-4 h-4" strokeWidth={2.6} aria-hidden />
        إضافة
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[240px] p-1.5">
        <DropdownMenuItem onClick={onSession} className="px-2.5 py-2 text-small font-semibold">جلسة مذاكرة</DropdownMenuItem>
        <DropdownMenuItem onClick={onAppointment} className="px-2.5 py-2 text-small font-semibold">موعد بتاريخه (تسليم، كويز…)</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onGo("/exams?add=1")} className="px-2.5 py-2 text-small font-semibold">اختبار</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onGo("/schedule")} className="px-2.5 py-2 text-small font-semibold">رفع الجدول الدراسي</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onGo("/pomodoro")} className="px-2.5 py-2 text-small font-semibold">جلسة تركيز حرّة</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  The day
// ═══════════════════════════════════════════════════════════════════════

function DayView({
  date,
  now,
  isDayOff,
  summary,
  items,
  onEdit,
  onDelete,
  onAdd,
}: {
  date: Date;
  now: Date;
  isDayOff: boolean;
  summary?: string;
  items: AgendaItem[];
  onEdit: (task: PlanTask) => void;
  onDelete: (task: PlanTask) => void;
  onAdd: () => void;
}) {
  const title = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(date);
  const timed = items.some((i) => !isOpen(i));

  return (
    <section aria-labelledby="day-title" className="min-w-0 space-y-3">
      <div>
        <h2 id="day-title" className="text-heading font-bold">
          {title}
          {dayKey(date) === dayKey(now) && <span className="ms-2 rounded-full bg-info-soft px-2 py-0.5 align-middle text-caption font-bold text-info-ink">اليوم</span>}
        </h2>
        {summary && <p className="mt-1 text-small text-ink-muted">{summary}</p>}
      </div>

      {items.length > 0 && <DayList date={date} now={now} items={items} manage={{ onEdit, onDelete, onNew: onAdd }} className="rounded-card border border-line bg-surface px-4 pt-1 pb-3 shadow-card" />}
      {!timed && (
        <div className="space-y-2 rounded-card border border-dashed border-line-strong px-5 py-6 text-center">
          <p className="text-body font-bold">{isDayOff ? "يوم راحتك، ما فيه شي له وقت." : "يوم فاضي من المحاضرات والمذاكرة."}</p>
          <Button variant="bare" onClick={onAdd} className="tap-area inline-flex items-center gap-1 rounded-control text-small font-bold text-info-ink">
            <Plus className="size-4" aria-hidden /> أضف جلسة
          </Button>
        </div>
      )}
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  Beside the day
// ═══════════════════════════════════════════════════════════════════════

function CourseBalance({
  shares,
  onAdd,
}: {
  shares: ReturnType<typeof courseShares>;
  onAdd: (code: string) => void;
}) {
  const max = Math.max(60, ...shares.map((s) => s.plannedMin));
  return (
    <section aria-labelledby="balance-title" className="rounded-card border border-line p-5 space-y-4">
      <h2 id="balance-title" className="font-bold">وقتك على المواد</h2>
      <ul className="space-y-3.5">
        {shares.map((s) => (
            <li key={s.code} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-small">
                <span className="min-w-0 truncate font-bold">
                  <CourseLink code={s.code}>{s.name}</CourseLink>
                </span>
                {s.sessions > 0 ? (
                  <span className="nums shrink-0 text-ink-muted">
                    {s.doneMin ? `${lengthInWords(s.doneMin)} من ` : ""}{lengthInWords(s.plannedMin)}
                  </span>
                ) : (
                  <span className="flex items-center gap-2 shrink-0 text-caption">
                    <span className="text-ink-muted">بدون جلسات</span>
                    <Button variant="bare" type="button" onClick={() => onAdd(s.code)} className="tap-area font-bold text-info-ink" aria-label={`أضف جلسة لـ ${s.name}`}>
                      أضف جلسة
                    </Button>
                  </span>
                )}
              </div>
              {/* planned (faded) under done (solid), both from the start edge */}
              <div className="relative h-2 rounded-full bg-surface-sunken overflow-hidden" aria-hidden>
                <div className="absolute inset-y-0 start-0 rounded-full bg-info-line" style={{ width: `${(s.plannedMin / max) * 100}%` }} />
                <div className="absolute inset-y-0 start-0 rounded-full bg-brand" style={{ width: `${(s.doneMin / max) * 100}%` }} />
              </div>
            </li>
        ))}
      </ul>
    </section>
  );
}

function Appointments({
  items,
  today,
  onAdd,
  onEdit,
  onDelete,
}: {
  items: PlanTask[];
  today: string;
  onAdd: () => void;
  onEdit: (task: PlanTask) => void;
  onDelete: (task: PlanTask) => void;
}) {
  const [showPast, setShowPast] = useState(false);
  const upcoming = items.filter((t) => t.targetDate! >= today);
  const past = items.filter((t) => t.targetDate! < today);
  const list = showPast ? [...past, ...upcoming] : upcoming;
  const fmt = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" });

  return (
    <section aria-labelledby="appointments-title" className="rounded-card border border-line p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="appointments-title" className="font-bold">مواعيدك المسجّلة</h2>
        <Button variant="bare" type="button" onClick={onAdd} className="tap-area text-small font-bold text-info-ink inline-flex items-center gap-1">
          <CalendarPlus className="w-4 h-4" aria-hidden /> سجّل موعد
        </Button>
      </div>
      {list.length === 0 ? (
        <p className="text-small text-ink-muted leading-6">سجّل تسليم أو كويز بتاريخه، ويظهر في يومه. اختباراتك مكانها «الاختبارات».</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((t) => {
            const isPast = t.targetDate! < today;
            const [y, m, d] = t.targetDate!.split("-").map(Number);
            return (
              <li key={taskKey(t)} className={cn("flex items-center gap-3 py-2.5", isPast && "opacity-60")}>
                <div className="flex-1 min-w-0">
                  <div className="text-small font-bold truncate">
                    <span className="text-ink-muted font-semibold me-1.5">{TYPE_LABEL[t.taskType ?? "other"] ?? "موعد"}</span>
                    {t.title}
                  </div>
                  <div className="text-caption text-ink-muted">
                    {fmt.format(new Date(y, m - 1, d))}، {formatClock(t.suggestedTime)}
                  </div>
                </div>
                <Button variant="bare" type="button" onClick={() => onEdit(t)} aria-label={`تعديل ${t.title}`} className="tap-area w-8 h-8 rounded-control text-ink-muted hover:text-ink hover:bg-surface-sunken inline-flex items-center justify-center">
                  <Pencil className="w-4 h-4" aria-hidden />
                </Button>
                <Button variant="bare" type="button" onClick={() => onDelete(t)} aria-label={`حذف ${t.title}`} className="tap-area w-8 h-8 rounded-control text-ink-muted hover:text-danger-ink hover:bg-danger-soft inline-flex items-center justify-center">
                  <Trash2 className="w-4 h-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {past.length > 0 && (
        <Button variant="bare" type="button" onClick={() => setShowPast((v) => !v)} className="text-caption font-bold text-ink-muted hover:text-ink">
          {showPast ? "أخفِ المواعيد السابقة" : `اعرض المواعيد السابقة (${past.length})`}
        </Button>
      )}
    </section>
  );
}

function AboutPlan({
  overview,
  generatedAt,
  peak,
  strategy,
  focus,
  dayOff,
  onEditPrefs,
}: {
  overview: string;
  generatedAt: string | null;
  peak: string;
  strategy: string;
  focus: number;
  dayOff: string;
  onEditPrefs: () => void;
}) {
  const built = generatedAt
    ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(new Date(generatedAt))
    : null;
  return (
    <section aria-labelledby="about-title" className="rounded-card bg-surface-sunken p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="about-title" className="font-bold">كيف انبنت الخطة</h2>
        <Button variant="bare" type="button" onClick={onEditPrefs} className="tap-area text-small font-bold text-info-ink inline-flex items-center gap-1">
          <SlidersHorizontal className="w-4 h-4" aria-hidden /> تفضيلاتك
        </Button>
      </div>
      {overview && <p className="text-small leading-7">{overview}</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-small">
        <div>
          <dt className="text-ink-muted text-caption">وقت نشاطك</dt>
          <dd className="font-bold">{peak}</dd>
        </div>
        <div>
          <dt className="text-ink-muted text-caption">طريقة الترتيب</dt>
          <dd className="font-bold">{strategy}</dd>
        </div>
        <div>
          <dt className="text-ink-muted text-caption">مدة التركيز</dt>
          <dd className="font-bold">{focus} دقيقة</dd>
        </div>
        <div>
          <dt className="text-ink-muted text-caption">يوم الراحة</dt>
          <dd className="font-bold">{dayOff}</dd>
        </div>
      </dl>
      {built && <p className="text-caption text-ink-muted">بنيتها {built}. لو غيّرت تفضيلاتك، أعد بناء الأسبوع عشان تنطبق.</p>}
    </section>
  );
}
