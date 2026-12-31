"use client";

/**
 * «اليوم» — what the student has now, today, and this week, in that order.
 *
 *   • Header        — greeting, the day in one sentence, date, focus streak
 *   • One nudge     — the agent's intervention, or missed plan sessions
 *   • سماء يومك     — what this moment is (in something, next, or free and for
 *     how long) under the real sun, and beside it «اليوم»: the whole day in
 *     order, acted on in place. A new student has the three first steps there
 *   • انتبه         — the next exam, and the course closest to its absence limit
 *   • Then          — the numbers, a question for فطن, the university
 *
 * Everything reads the same agenda as «وقتي» (lib/agenda.ts); the GPA
 * analysis lives in «معدّلي».
 */

import { useMemo, useState } from "react";
import { useNow } from "@/lib/use-now";
import { useBumpOnIncrease } from "@/lib/use-bump";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Flame, History, Timer } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Button } from "@/components/ds/button";
import { Skeleton } from "@/components/ds/states";
import { AskFaten } from "@/components/dashboard/ask-faten";
import { StatusStrip } from "@/components/dashboard/status-strip";
import { TodayTimeline } from "@/components/dashboard/today-view";
import { DaySky } from "@/components/dashboard/day-sky";
import { FirstSteps } from "@/components/dashboard/first-steps";
import { Heed } from "@/components/dashboard/heed";
import { dayKey } from "@/lib/exams";
import { UniversityNewsCard } from "@/components/dashboard/university-news-card";
import { AcademicCalendarCard } from "@/components/dashboard/academic-calendar";
import { PanelTabs } from "@/components/ui/panel-tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmailVerificationReminder } from "@/components/email-verification-reminder";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";
import { usePomodoroStore } from "@/store/pomodoroStore";
import { useGraduationProgress } from "@/lib/use-graduation";
import { useLatch } from "@/lib/use-latch";
import { dayLine, momentOf, termWeek } from "@/lib/today";
import { buildAgenda, formatMinutes } from "@/lib/agenda";
import { pauseOn } from "@/lib/teaching-days";
import { missedSessions } from "@/lib/due";
import { prayerTimesFor } from "@/lib/prayer-times";
import { DAY_OFF_INDEX, useAgendaInput } from "@/lib/use-study-plan";
import { count } from "@/lib/format-date";
import { useDashboardAnalytics } from "@/components/dashboard/use-dashboard-analytics";
import { AgenticInterventionBanner, InterventionDialogContent } from "@/components/dashboard/agentic-intervention";
import { useAttendanceRows } from "@/components/dashboard/use-attendance-rows";
import { PAGE } from "@/components/ds/page";
import { cn } from "@/lib/utils";
import { useSoon } from "@/lib/use-soon";

const MissedDialog = dynamic(() => import("@/components/time/missed-dialog").then((m) => m.MissedDialog), { ssr: false });

/** The missed sessions the student said to leave: they stay undone, and are not brought up again on this device. */
const QUIET_KEY = "uqu_missed_quiet";

/** A plain element (not a component) because base-ui clones it with its own props. */
const CARD_TRIGGER = (
  <div role="button" tabIndex={0} className="block w-full text-right cursor-pointer focus:outline-none h-full" />
);

/** What the first presses here open. */
const SOON = [() => import("@/components/time/missed-dialog"), () => import("@/components/time/place-dialog")];

export default function DashboardPage() {
  useSoon(SOON);
  const basic = useProfileStore((s) => s.basic);
  const goals = useProfileStore((s) => s.goals);
  const completedCourses = useTranscriptStore((s) => s.completedCourses);
  const currentCourses = useTranscriptStore((s) => s.currentCourses);
  const transcriptGpa = useTranscriptStore((s) => s.gpa);
  const transcriptStudentName = useTranscriptStore((s) => s.name || s.nameEn);
  const streak = usePomodoroStore((s) => s.currentStreak);
  const focusEnds = usePomodoroStore((s) => (s.timerState === "running" && s.mode === "focus" ? s.endsAt : null));
  const streakBump = useBumpOnIncrease<SVGSVGElement>(streak);
  const graduation = useGraduationProgress();
  const attendance = useAttendanceRows();

  const currentGpa = transcriptGpa ?? goals.currentGpa ?? 0;
  const targetGpa = goals.targetGpa ?? 0;
  const earnedHours = useMemo(
    () => completedCourses.reduce((sum, c) => sum + (c.creditHours ?? 0), 0),
    [completedCourses],
  );

  // Still fetched here for the agent's intervention banner (the backend's
  // self-healing loop rides on the same analytics call).
  const { analyticsData, analyticsError, hydrated } = useDashboardAnalytics({
    currentGpa,
    targetGpa,
    earnedHours,
    completedCourses,
    currentCourses,
  });
  const agenticAction = analyticsData?.agentic_action;
  const showIntervention = analyticsError?.kind !== "migration" && !!agenticAction?.active;

  const [missedOpen, setMissedOpen] = useState(false);
  const missedMounted = useLatch(missedOpen);
  const [quiet, setQuiet] = useState<string | null>(() => (typeof window === "undefined" ? null : localStorage.getItem(QUIET_KEY)));

  const studentFirstName = (basic.name || transcriptStudentName || "").split(" ").filter(Boolean)[0] || null;
  const greeting = studentFirstName ? `أهلاً ${studentFirstName}` : "أهلاً بك";

  // One clock for the page, right by the minute, so every block agrees on the time.
  const now = useNow();
  const week = now ? termWeek(now) : null;
  const input = useAgendaInput();
  const dayOff = useProfileStore((s) => s.preferences.dayOff);
  // nothing of theirs is here yet: the way in, not empty boxes
  const fresh = input.schedule.length === 0 && input.tasks.length === 0 && input.exams.length === 0;
  const restDay = DAY_OFF_INDEX[dayOff];
  const resting = now !== null && restDay === now.getDay();
  const minute = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const items = useMemo(() => (now ? buildAgenda(now, { ...input, prayers: prayerTimesFor(now, ["dhuhr", "asr", "maghrib", "isha"]) }) : []), [now, input]);
  const moment = useMemo(() => (now ? momentOf(now, input, restDay) : null), [now, input, restDay]);
  const line = now && !fresh ? dayLine(items, minute, resting, pauseOn(now)?.title) : null;
  // today's own are in the day's list; these are from the days before it
  const today = now ? dayKey(now) : "";
  const missed = useMemo(() => (now ? missedSessions(now, input).filter((d) => d.date !== dayKey(now)) : []), [now, input]);
  const missedKey = missed.map((d) => d.key).join("\n");
  const dateLine = now
    ? [
        new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(now),
        week ? `الأسبوع ${week.week}` : null,
      ]
        .filter(Boolean)
        .join("، ")
    : " ";

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />

      <main className={cn(PAGE, "space-y-5")}>
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h1 className="text-title font-bold text-balance">{greeting}</h1>
            <p className="text-small text-ink-muted">{dateLine}</p>
          </div>
          {focusEnds !== null ? (
            <Link href="/pomodoro" prefetch={false} className="nums flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-info-line bg-info-soft px-3.5 text-small font-bold text-info-ink focus-ring">
              <Timer className="size-4" aria-hidden />
              <span className="sr-only">جلسة تركيز شغالة،</span> تخلص {formatMinutes(new Date(focusEnds).getHours() * 60 + new Date(focusEnds).getMinutes())}
            </Link>
          ) : streak > 0 && (
          // The focus streak. Its name starts with what is shown, then says what it is.
          <Link
            href="/pomodoro"
            prefetch={false}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-warning-line bg-warning-soft px-3.5 text-warning-ink motion-fast transition-colors hover:border-warning-ink focus-ring"
          >
            <Flame ref={streakBump} className="size-4 fill-current" aria-hidden />
            <span className="nums text-body font-bold">{streak}</span>
            <span className="text-small font-medium">{count(streak, "يوم", "أيام").split(" ")[1]}</span>
            <span className="sr-only">، سلسلة التركيز</span>
          </Link>
          )}
          {/* the day in a sentence, on the whole width of a phone */}
          {line && <p className="nums w-full text-subheading text-balance">{line}</p>}
        </header>

        <EmailVerificationReminder />

        {/* One nudge at most: the agent's intervention wins over missed sessions. */}
        {showIntervention && agenticAction ? (
          <Dialog>
            <DialogTrigger nativeButton={false} render={CARD_TRIGGER}>
              <AgenticInterventionBanner action={agenticAction} />
            </DialogTrigger>
            <InterventionDialogContent action={agenticAction} />
          </Dialog>
        ) : (
          missed.length > 0 && missedKey !== quiet && (
            <div role="status" className="flex items-center gap-3 rounded-card border border-info-line bg-info-soft px-4 py-3 text-info-ink">
              <History className="size-5 shrink-0" aria-hidden />
              <p className="flex-1 text-body text-ink">
                {missed.length === 1 ? `فاتتك جلسة «${missed[0].task.title}» هالأسبوع.` : `فاتتك ${count(missed.length, "جلسة", "جلسات", "جلستين")} هالأسبوع.`}
              </p>
              <Button variant="primary" size="sm" onClick={() => setMissedOpen(true)} className="shrink-0">
                رتّبها
              </Button>
            </div>
          )
        )}

        {!now || !moment ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" aria-busy="true">
            <Skeleton className="h-80 rounded-dialog" />
            <Skeleton className="h-80 rounded-dialog" />
            <Skeleton className="h-24 rounded-card lg:col-span-2" />
          </div>
        ) : (
          <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <DaySky now={now} moment={moment} input={input} dayOff={resting} />
            {fresh ? <FirstSteps /> : <TodayTimeline now={now} items={items} />}
          </div>
          <Heed today={today} items={items} minute={minute} />
          <div className={cn("grid gap-6 lg:items-start", !fresh && "lg:grid-cols-2")}>
            {!fresh && (
                <section aria-labelledby="status-title" className="min-w-0 space-y-2">
                  <h2 id="status-title" className="px-1 text-subheading font-bold">وضعي الأكاديمي</h2>
                  <StatusStrip
                    hydrated={hydrated}
                    gpa={currentGpa}
                    earned={graduation?.earned ?? earnedHours}
                    planHours={graduation?.planHours ?? null}
                    absence={attendance[0]?.st.level ?? null}
                  />
                </section>
            )}
            <div className="min-w-0 space-y-6">
              <AskFaten />
              <FromUniversity />
            </div>
          </div>
          </>
        )}

        {missedMounted && (
          <MissedDialog
            open={missedOpen}
            onOpenChange={setMissedOpen}
            onQuiet={() => {
              localStorage.setItem(QUIET_KEY, missedKey);
              setQuiet(missedKey);
              setMissedOpen(false);
            }}
          />
        )}
      </main>
    </div>
  );
}

/** The next UQU calendar date; the full calendar and the news open in a dialog. */
function FromUniversity() {
  return (
    <section aria-labelledby="uqu-title" className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 id="uqu-title" className="text-subheading font-bold">من الجامعة</h2>
        <Dialog>
          <DialogTrigger className="rounded-control text-small font-semibold text-info-ink hover:underline focus-ring">التقويم والأخبار</DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto rounded-dialog sm:max-w-[min(640px,calc(100%-2rem))]">
            <DialogHeader>
              <DialogTitle>من الجامعة</DialogTitle>
            </DialogHeader>
            <PanelTabs
              label="من الجامعة"
              tabs={[
                { value: "calendar", label: "التقويم", content: <AcademicCalendarCard bare limit={8} /> },
                { value: "news", label: "أخبار الجامعة", content: <UniversityNewsCard bare limit={6} /> },
              ]}
            />
          </DialogContent>
        </Dialog>
      </div>
      <AcademicCalendarCard bare limit={1} />
    </section>
  );
}
