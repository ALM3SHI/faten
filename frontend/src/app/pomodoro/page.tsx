"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useBumpOnIncrease } from "@/lib/use-bump";
import { useHydrated } from "@/lib/use-hydrated";
import { AnimatePresence, domAnimation, LazyMotion, m as motion } from "framer-motion";
import { Play, Pause, RotateCcw, Coffee, Zap, Volume2, VolumeX, X, BookOpen, Sparkles } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button as UiButton } from "@/components/ui/button";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ui/card";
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
import { Scene } from "@/components/look/scene";
import { Fennec } from "@/components/fennec/fennec";
import { feel } from "@/store/fennecStore";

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
  const isBreak = mode !== "focus";
  const isLongBreak = mode === "longBreak";
  // a length typed in by hand is longer than the mode's own: the day is as long as the session
  const progress = hydrated ? Math.min(1, Math.max(0, 1 - timeLeft / Math.max(modeDuration(mode), timeLeft, 1))) : 0;

  return (
    // Only a short fade, so the light feature set. Bundled with the page, not
    // loaded later: without it the session banner would stay hidden.
    <LazyMotion features={domAnimation}>
    <div className="ds-page min-h-screen bg-canvas text-ink pb-20">
      <Navbar />
      <main className="container mx-auto pt-24 px-4 flex flex-col items-center">

        <SectionTabs className="mb-6 self-stretch" />
        <div className="text-center mb-8">
          <h1 className="text-title font-bold mb-4">جلسة تركيز</h1>
          <p className="text-ink-muted">
            ركّز 25 دقيقة ثم خذ راحة قصيرة (تقنية البومودورو).
          </p>
        </div>

        {/* ── Active task card (or free-session text) ─────────────── */}
        <div className="w-full max-w-xl mb-6">
          <AnimatePresence mode="wait">
            {activeTask && mode === "focus" ? (
              <motion.div
                key="active-task"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <Card className="border shadow-card rounded-card border-info-line bg-info-soft p-4 relative overflow-hidden">
                  <div className="absolute -top-10 -right-10 w-28 h-28 rounded-full bg-info-soft blur-3xl pointer-events-none" />
                  <div className="relative flex items-start gap-3">
                    <div className="w-10 h-10 rounded-control bg-info-soft border border-info-line flex items-center justify-center text-info-ink shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-caption font-bold uppercase tracking-wider text-info-ink">
                          مهمة نشطة
                        </span>
                        <span className="text-caption font-bold px-2 py-0.5 rounded-full bg-info-soft text-info-ink border border-info-line font-mono">
                          {activeTask.courseCode}
                        </span>
                        {activeTask.courseName && (
                          <span className="text-caption text-ink-muted truncate">
                            · {activeTask.courseName}
                          </span>
                        )}
                      </div>
                      <h2 className="font-bold text-body leading-snug truncate">
                        {activeTask.title}
                      </h2>
                      <p className="text-caption text-ink-muted mt-0.5 font-mono">
                        {activeTask.durationMinutes} دقيقة · جلسة بومودورو واحدة
                      </p>
                      {course && (
                        <Link href={courseHref(course.key)} prefetch={false} className="mt-1 inline-block rounded-control text-caption font-bold text-info-ink hover:underline focus-ring">
                          محاضرات المادة
                        </Link>
                      )}
                    </div>
                    <Button variant="bare"
                      onClick={clearActiveTask}
                      className="text-ink-muted hover:text-ink text-caption font-bold inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-control hover:bg-surface-sunken transition-colors"
                      aria-label="إلغاء الارتباط بالمهمة"
                    >
                      <X className="w-3 h-3" />
                      إلغاء الارتباط
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ) : mode === "focus" ? (
              <motion.div
                key="free-session"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center gap-2 text-ink-muted text-small font-bold"
              >
                <Sparkles className="w-4 h-4" />
                جلسة تركيز
              </motion.div>
            ) : (
              <motion.div
                key="break-banner"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center gap-2 text-success-ink text-small font-bold"
              >
                <Coffee className="w-4 h-4" />
                {isLongBreak ? "وقت استراحة طويلة" : "وقت استراحة"}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Timer card ─────────────────────────────────────────── */}
        {/* The sun crosses the sky as the session does; breaks are evening and night. */}
        <Scene
          minute={isLongBreak ? 1290 : isBreak ? 1050 : 400 + 420 * progress}
          sun={0.08 + 0.84 * progress}
          band
          className="flex min-h-[34rem] w-full max-w-3xl flex-col items-center gap-7 rounded-dialog px-6 pt-8 pb-10 shadow-card [--land-min:46rem]"
        >
          {/* Mode switcher */}
          <div className="flex bg-surface-sunken p-1.5 rounded-card relative z-10">
            <ModeBtn label="تركيز" active={mode === "focus"} accent="uqu" onClick={() => switchMode("focus")} />
            <ModeBtn
              label="استراحة"
              active={mode === "shortBreak"}
              accent="emerald"
              onClick={() => switchMode("shortBreak")}
            />
            <ModeBtn
              label="استراحة طويلة"
              active={mode === "longBreak"}
              accent="teal"
              onClick={() => switchMode("longBreak")}
            />
          </div>

          {/* Timer display */}
          <div className="relative flex flex-col items-center gap-3">
            <div
              className={cn(
                "text-[clamp(4.5rem,22vw,7.5rem)] font-bold tracking-tighter leading-none select-none font-mono tabular-nums transition-colors",
                "text-white [text-shadow:0_2px_18px_rgb(20_12_60/0.35)]",
              )}
            >
              {hydrated ? formatTime(timeLeft) : "--:--"}
            </div>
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
                  className="w-16 rounded-control border border-line bg-surface-sunken px-2 py-1 text-center font-mono text-ink outline-none focus:border-info-line"
                  aria-label="المدة بالدقائق"
                />
                <span>دقيقة</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-6">
            <UiButton
              onClick={resetTimer}
              variant="outline"
              className="w-16 h-16 rounded-card border-line border bg-surface shadow-card text-ink-muted hover:text-ink"
              aria-label="إعادة الضبط"
            >
              <RotateCcw className="w-6 h-6" />
            </UiButton>

            <UiButton
              onClick={toggleTimer}
              className={cn(
                "w-24 h-24 rounded-card shadow-card transition-all scale-110",
                isBreak
                  ? "border border-success-line bg-success-soft text-success-ink hover:border-success-ink"
                  : "bg-brand text-on-brand hover:bg-brand-hover",
              )}
              aria-label={isRunning ? "إيقاف مؤقت" : "تشغيل"}
            >
              {isRunning ? (
                <Pause className="w-10 h-10 fill-current" />
              ) : (
                <Play className="w-10 h-10 fill-current ml-1" />
              )}
            </UiButton>

            <UiButton
              onClick={() => setMuted(!muted)}
              variant="outline"
              className="w-16 h-16 rounded-card border-line border bg-surface shadow-card text-ink-muted hover:text-ink"
              aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"}
            >
              {muted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
            </UiButton>
          </div>

          {/* Session counter */}
          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-surface-sunken border border-line text-caption font-bold text-ink-muted">
            <Zap ref={sessionsBump} className="w-3 h-3 text-warning-ink" aria-hidden />
            <span>
              أكملت {completedSessions}{" "}
              {completedSessions === 1 ? "جلسة تركيز" : "جلسات تركيز"} اليوم!
            </span>
            {completedSessions >= 4 && (
              <span className="text-success-ink mr-1">
                · 🏆 استحقيت {Math.floor(completedSessions / 4)} استراحة طويلة
              </span>
            )}
          </div>

          <div className="absolute bottom-0 end-[4%] h-24 w-28 sm:h-32 sm:w-40 [[data-look=desert]_&]:bottom-6" aria-hidden>
            <Fennec mood={isBreak ? "sleepy" : isRunning ? "listen" : undefined} className="absolute -bottom-2 left-0 w-full sm:-bottom-4" />
          </div>
        </Scene>

        {/* Tips */}
        <div className="grid md:grid-cols-3 gap-6 mt-16 max-w-4xl w-full">
          <TipCard
            title={`قاعدة ${pomodoroFocus}:${pomodoroShortBreak}`}
            desc={`${pomodoroFocus} دقيقة من العمل العميق تليها ${pomodoroShortBreak} دقائق من الراحة التامة.`}
          />
          <TipCard
            title="الاستراحة الحقيقية"
            desc="ابتعد عن الشاشات تماماً خلال وقت الاستراحة لتحفيز عقلك."
          />
          <TipCard
            title="تجنب المشتتات"
            desc="أغلق إشعارات الجوال وضع هاتفك بعيداً عن منطقة الدراسة."
          />
        </div>
      </main>
    </div>
    </LazyMotion>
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

function ModeBtn({
  label,
  active,
  accent,
  onClick,
}: {
  label: string;
  active: boolean;
  accent: "uqu" | "emerald" | "teal";
  onClick: () => void;
}) {
  const accentClass =
    accent === "uqu"
      ? "bg-brand text-on-brand"
      : accent === "emerald"
        ? "border border-success-line bg-success-soft text-success-ink "
        : "border border-success-line bg-success-soft text-success-ink ";

  return (
    <Button variant="bare"
      onClick={onClick}
      className={cn(
        "px-5 py-2 rounded-control text-small font-bold transition-all whitespace-nowrap",
        active ? accentClass : "text-ink-muted hover:text-ink",
      )}
    >
      {label}
    </Button>
  );
}

function TipCard({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="border border-line bg-surface shadow-card p-6 rounded-card space-y-2">
      <h4 className="font-bold text-small text-info-ink">{title}</h4>
      <p className="text-caption text-ink-muted leading-relaxed">{desc}</p>
    </div>
  );
}
