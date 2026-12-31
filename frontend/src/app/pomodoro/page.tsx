"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useBumpOnIncrease } from "@/lib/use-bump";
import { useHydrated } from "@/lib/use-hydrated";
import { Play, Pause, RotateCcw, Zap, Volume2, VolumeX, X } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button, IconButton } from "@/components/ds/button";
import { PAGE } from "@/components/ds/page";
import { Stage } from "@/components/look/stage";
import { count } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import {
  usePomodoroStore,
  type PomodoroMode,
} from "@/store/pomodoroStore";
import { useProfileStore } from "@/store/profileStore";
import { courseHref, findCourse } from "@/lib/courses";
import { useCourses } from "@/lib/use-courses";
import { finishSession } from "@/lib/study-session";
import {
  getFocusDurationMinutesForLog,
  getFocusDurationSeconds,
  isPomodoroTestDurationActive,
  logPomodoroSession,
  todayYmd,
} from "@/lib/pomodoro";
import { feel } from "@/store/fennecStore";
import { StartButton } from "@/components/plan/start-button";
import { buildAgenda, formatMinutes } from "@/lib/agenda";
import { useAgendaInput } from "@/lib/use-study-plan";

export default function PomodoroPage() {
  // ── Pomodoro store ────────────────────────────────────────────────
  const timeLeft = usePomodoroStore((s) => s.timeLeft);
  const timerState = usePomodoroStore((s) => s.timerState);
  const mode = usePomodoroStore((s) => s.mode);
  const activeTask = usePomodoroStore((s) => s.activeTask);
  const course = findCourse(useCourses(), activeTask?.courseCode);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const sessionsBump = useBumpOnIncrease<SVGSVGElement>(completedSessions);
  const setTimeLeft = usePomodoroStore((s) => s.setTimeLeft);
  const setTimerState = usePomodoroStore((s) => s.setTimerState);
  const setMode = usePomodoroStore((s) => s.setMode);
  const setActiveTask = usePomodoroStore((s) => s.setActiveTask);
  const incrementSession = usePomodoroStore((s) => s.incrementSession);

  // ── Preferences ───────────────────────────────────────────────────
  const pomodoroFocus = useProfileStore((s) => s.preferences.pomodoroFocus);
  const pomodoroShortBreak = useProfileStore((s) => s.preferences.pomodoroShortBreak);
  const pomodoroLongBreak = useProfileStore((s) => s.preferences.pomodoroLongBreak);

  const isRunning = timerState === "running";
  const canEditDuration = !isRunning;

  const MIN_DURATION_MINUTES = 1;
  const MAX_DURATION_MINUTES = 180;

  // ── Local UI state ────────────────────────────────────────────────
  const [muted, setMuted] = useState(false);
  const [minutesDraft, setMinutesDraft] = useState<string | null>(null);
  // SSR/hydration guard for the timer value — useProfileStore is
  // persisted, so the first paint can show stale defaults before
  // rehydration. Show "--:--" until the client takes over.
  const hydrated = useHydrated();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- drop an unsaved edit once the timer starts
    if (isRunning) setMinutesDraft(null);
  }, [isRunning]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- drop an unsaved edit when switching mode
    setMinutesDraft(null);
  }, [mode]);

  useEffect(() => {
    if (!hydrated || !isPomodoroTestDurationActive()) return;
    if (mode === "focus" && timerState === "idle") {
      setTimeLeft(
        getFocusDurationSeconds(activeTask?.durationMinutes ?? pomodoroFocus),
      );
    }
  }, [
    hydrated,
    mode,
    timerState,
    activeTask,
    pomodoroFocus,
    setTimeLeft,
  ]);

  // ── Default duration helper (in seconds) ──────────────────────────
  // For focus mode, an active task's duration overrides the profile
  // default — the user opted into a specific session length.
  const modeDuration = (m: PomodoroMode): number => {
    if (m === "focus") {
      return getFocusDurationSeconds(activeTask?.durationMinutes ?? pomodoroFocus);
    }
    if (m === "shortBreak") return pomodoroShortBreak * 60;
    return pomodoroLongBreak * 60;
  };

  // ── Countdown engine ──────────────────────────────────────────────
  // The completion handler captures a lot of state that changes during
  // a session (mode, activeTask, completedSessions, muted). To keep
  // the running interval from going stale we stash the freshest
  // version in a ref and call it through that.
  const handleCompleteRef = useRef<() => void>(() => {});
  const handleComplete = () => {
    setTimerState("idle");
    if (!muted) playBeep();
    feel(mode === "focus" ? "proud" : "listen", { ms: 2200 });

    if (mode === "focus") {
      // Mark the linked plan task done in the global plan store. If
      // there's no linked task (free focus session), this is a no-op.
      if (activeTask?.planTaskKey) {
        finishSession(activeTask.planTaskKey);
      }
      // Clear the active task — break time isn't tied to any specific
      // study session, and the user can launch a new task afterwards.
      setActiveTask(null);

      // Increment first, then decide which break to switch to. Standard
      // Pomodoro: long break after every 4th focus session.
      const justFinished = completedSessions + 1;
      incrementSession();
      const durationMin = getFocusDurationMinutesForLog(
        activeTask?.durationMinutes ?? pomodoroFocus,
      );
      void logPomodoroSession({
        courseCode: activeTask?.courseCode ?? "",
        courseName: activeTask?.courseName ?? activeTask?.title ?? "مذاكرة عامة",
        duration: durationMin,
        type: "focus",
        date: todayYmd(),
        completedAt: new Date().toISOString(),
      }).catch((err) => {
        console.error("[pomodoro] logPomodoroSession failed:", err);
      });
      const nextMode: PomodoroMode =
        justFinished > 0 && justFinished % 4 === 0 ? "longBreak" : "shortBreak";
      setMode(nextMode);
      setTimeLeft(
        (nextMode === "longBreak" ? pomodoroLongBreak : pomodoroShortBreak) * 60,
      );
    } else {
      // Break → next focus block.
      setMode("focus");
      setTimeLeft(getFocusDurationSeconds(pomodoroFocus));
    }
  };

  // Refresh the ref after every render (refs must not be written during render).
  useEffect(() => {
    handleCompleteRef.current = handleComplete;
  });

  // The interval itself only depends on whether the timer is running.
  // We deliberately don't list other deps — completion is routed
  // through the ref above so the interval body stays stable.
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (!isRunning) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    intervalRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          // Stop the clock and fire completion AFTER the state
          // update lands, so handleComplete sees the final 0.
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          setTimeout(() => handleCompleteRef.current(), 0);
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  // ── Controls ──────────────────────────────────────────────────────
  const toggleTimer = () => {
    if (timeLeft <= 0) {
      // Edge case: timer hit 0 but user wants to start again — reset
      // to the current mode's default first.
      setTimeLeft(modeDuration(mode));
    }
    setTimerState(isRunning ? "paused" : "running");
  };

  const resetTimer = () => {
    setTimerState("idle");
    setTimeLeft(modeDuration(mode));
  };

  const switchMode = (next: PomodoroMode) => {
    setTimerState("idle");
    setMode(next);
    setTimeLeft(modeDuration(next));
  };

  // Clear without resetting the timer per spec — user might want to
  // keep counting down even though the link is gone.
  const clearActiveTask = () => setActiveTask(null);

  const secondsToMinutes = (seconds: number) =>
    Math.min(
      MAX_DURATION_MINUTES,
      Math.max(MIN_DURATION_MINUTES, Math.ceil(Math.max(0, seconds) / 60)),
    );

  const commitDurationMinutes = (raw: string) => {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setMinutesDraft(null);
      return;
    }
    const clamped = Math.min(
      MAX_DURATION_MINUTES,
      Math.max(MIN_DURATION_MINUTES, parsed),
    );
    setTimeLeft(clamped * 60);
    setMinutesDraft(null);
  };

  const durationMinutesDisplay =
    minutesDraft ?? String(secondsToMinutes(timeLeft));

  // ── Visual mode tokens ────────────────────────────────────────────
  // a length typed in by hand is longer than the mode's own: the day is as long as the session
  const progress = hydrated ? Math.min(1, Math.max(0, 1 - timeLeft / Math.max(modeDuration(mode), timeLeft, 1))) : 0;

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className={cn(PAGE, "space-y-8")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage art="focus" title="جلسة تركيز" className="sm:min-h-[28rem]">
            {/* What this session is for */}
            {activeTask && mode === "focus" ? (
              <div className="mb-5 flex items-start justify-between gap-3 rounded-control bg-white/15 px-4 py-3">
                <div className="min-w-0">
                  <h2 className="truncate font-bold">{activeTask.title}</h2>
                  <p className="text-small text-white/90">
                    {[activeTask.courseName, count(activeTask.durationMinutes, "دقيقة", "دقايق", "دقيقتين")].filter(Boolean).join("، ")}
                  </p>
                  {course && (
                    <Link href={courseHref(course.key)} prefetch={false} className="mt-1 inline-block rounded-control text-small font-bold underline underline-offset-4 focus-ring">
                      محاضرات المادة
                    </Link>
                  )}
                </div>
                <Button variant="bare" onClick={clearActiveTask} className="tap-area rounded-control p-1" aria-label="إلغاء الارتباط بالمهمة">
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
            ) : null}

            <div className="inline-flex rounded-control bg-white/15 p-1">
              <ModeBtn label="تركيز" active={mode === "focus"} onClick={() => switchMode("focus")} />
              <ModeBtn label="استراحة" active={mode === "shortBreak"} onClick={() => switchMode("shortBreak")} />
              <ModeBtn label="استراحة طويلة" active={mode === "longBreak"} onClick={() => switchMode("longBreak")} />
            </div>

            <div dir="ltr" className="nums mt-4 text-right text-[clamp(4.5rem,21vw,7rem)] leading-none font-extrabold tracking-tight">
              {hydrated ? formatTime(timeLeft) : "--:--"}
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden>
              <div className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button data-fennec="focus-start" size="lg" onClick={toggleTimer} variant="picture" className="px-7">
                {isRunning ? <Pause className="fill-current" aria-hidden /> : <Play className="fill-current" aria-hidden />}
                {isRunning ? "وقّف" : "ابدأ"}
              </Button>
              <IconButton label="إعادة الضبط" onClick={resetTimer} className="text-white hover:bg-white/15">
                <RotateCcw aria-hidden />
              </IconButton>
              <IconButton label={muted ? "تشغيل الصوت" : "كتم الصوت"} onClick={() => setMuted(!muted)} className="text-white hover:bg-white/15">
                {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
              </IconButton>
              {hydrated && canEditDuration && (
              <div className="flex items-center gap-2 text-small font-bold text-white">
                <label htmlFor="pomodoro-duration-minutes" className="sr-only">
                  المدة بالدقائق
                </label>
                <input
                  id="pomodoro-duration-minutes"
                  type="number"
                  inputMode="numeric"
                  min={MIN_DURATION_MINUTES}
                  max={MAX_DURATION_MINUTES}
                  step={1}
                  value={durationMinutesDisplay}
                  onChange={(e) => {
                    const next = e.target.value.replace(/[^\d]/g, "");
                    setMinutesDraft(next);
                    if (next !== "") {
                      commitDurationMinutes(next);
                    }
                  }}
                  onBlur={() => {
                    if (minutesDraft === null || minutesDraft === "") {
                      setMinutesDraft(null);
                      return;
                    }
                    commitDurationMinutes(minutesDraft);
                  }}
                  className="nums h-11 w-16 rounded-control border-0 bg-white/90 px-2 text-center text-[#1b1845] outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label="المدة بالدقائق"
                />
                <span>دقيقة</span>
              </div>
            )}
            </div>
          </Stage>
        </div>

        <p className="flex items-center gap-2 font-semibold">
          <Zap ref={sessionsBump} className="size-4 text-lamp" aria-hidden />
          <span>
            {completedSessions === 0 ? "ما بديت جلسات اليوم للحين." : `أكملت ${count(completedSessions, "جلسة تركيز", "جلسات تركيز", "جلستي تركيز")} اليوم`}
            {completedSessions >= 4 && `، واستحقيت ${count(Math.floor(completedSessions / 4), "استراحة طويلة", "استراحات طويلة", "استراحتين طويلتين")}`}
          </span>
        </p>

        <FocusOn active={activeTask?.planTaskKey ?? null} rule={`ركّز ${count(pomodoroFocus, "دقيقة", "دقايق")}، ثم ارتاح ${count(pomodoroShortBreak, "دقيقة", "دقايق")} بعيد عن الشاشات.`} />
      </main>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Short pleasant chime via the Web Audio API — no external asset
 * required, no CORS, no network call. Falls through silently on
 * browsers that block audio without a user gesture.
 */
function playBeep() {
  if (typeof window === "undefined") return;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const tones = [880, 660]; // two-note descent — "ding-dong" feel
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const start = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
      osc.start(start);
      osc.stop(start + 0.45);
    });
    // Close after a beat so we don't leak audio contexts.
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {
    /* user-gesture missing or audio blocked — no-op */
  }
}

// ── Sub-components ─────────────────────────────────────────────────────

function ModeBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <Button
      variant="bare"
      onClick={onClick}
      aria-pressed={active}
      className={cn("h-9 rounded-sm px-3 text-small font-bold whitespace-nowrap transition-colors sm:px-4", active ? "bg-white text-[#2a2466]" : "text-white hover:bg-white/15")}
    >
      {label}
    </Button>
  );
}

/** Today's sessions still to do, each one press from the timer; with none, the rule of it. */
function FocusOn({ active, rule }: { active: string | null; rule: string }) {
  const input = useAgendaInput();
  const mounted = useHydrated();
  const today = useMemo(() => (mounted ? buildAgenda(new Date(), input) : []), [mounted, input]);
  const left = today.flatMap((i) => (i.kind === "task" && !i.task.targetDate && !i.done && i.key !== active ? [i] : []));
  return (
    <section aria-labelledby="focus-on" className="space-y-3">
      <div>
        <h2 id="focus-on" className="text-heading font-bold">{left.length ? "على وش تركز؟" : "ابدأ على اللي تبي"}</h2>
        <p className="text-small text-ink-muted">{rule}</p>
      </div>
      {left.length > 0 && (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface shadow-card">
          {left.map((i) => (
            <li key={i.key} className="flex items-center gap-4 px-5 py-3.5">
              <span className="nums w-16 shrink-0 text-small font-semibold">{formatMinutes(i.start)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{i.task.title}</span>
                <span className="block text-small text-ink-muted">{[i.task.courseName, count(i.task.durationMinutes, "دقيقة", "دقايق")].filter(Boolean).join("، ")}</span>
              </span>
              <StartButton size="sm" task={i.task} sessionKey={i.key} className="shrink-0" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
