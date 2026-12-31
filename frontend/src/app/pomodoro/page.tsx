"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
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
import { secondsLeft, usePomodoroStore, type PomodoroMode } from "@/store/pomodoroStore";
import { useProfileStore } from "@/store/profileStore";
import { courseHref, findCourse } from "@/lib/courses";
import { useCourses } from "@/lib/use-courses";
import { formatMinutes } from "@/lib/agenda";
import { getFocusDurationSeconds } from "@/lib/pomodoro";

const MIN_MINUTES = 1;
const MAX_MINUTES = 180;

/** The clock by the second while something runs, right again the moment a sleeping page wakes. */
function useSecond(running: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) return;
    const read = () => setNow(Date.now());
    read();
    const tick = window.setInterval(read, 1000);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", read);
    };
  }, [running]);
  return now;
}

// under the timer: it comes after the page, which is for starting at once
const FocusOn = dynamic(() => import("@/components/plan/focus-on").then((m) => m.FocusOn), { ssr: false });

export default function PomodoroPage() {
  // The timer is kept on the device: the first paint must not show what the server could not know.
  const hydrated = useHydrated();
  const timerState = usePomodoroStore((s) => s.timerState);
  const savedLeft = usePomodoroStore((s) => s.timeLeft);
  const savedLength = usePomodoroStore((s) => s.length);
  const endsAt = usePomodoroStore((s) => s.endsAt);
  const savedMode = usePomodoroStore((s) => s.mode);
  const savedTask = usePomodoroStore((s) => s.activeTask);
  const muted = usePomodoroStore((s) => s.muted);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const sessionsBump = useBumpOnIncrease<SVGSVGElement>(completedSessions);
  const { setTimeLeft, setTimerState, setMode, setActiveTask, setMuted } = usePomodoroStore.getState();
  const mode: PomodoroMode = hydrated ? savedMode : "focus";
  const activeTask = hydrated ? savedTask : null;
  const course = findCourse(useCourses(), activeTask?.courseCode);

  const pomodoroFocus = useProfileStore((s) => s.preferences.pomodoroFocus);
  const pomodoroShortBreak = useProfileStore((s) => s.preferences.pomodoroShortBreak);
  const pomodoroLongBreak = useProfileStore((s) => s.preferences.pomodoroLongBreak);
  const own =
    mode === "focus" ? getFocusDurationSeconds(activeTask?.durationMinutes ?? pomodoroFocus) : (mode === "shortBreak" ? pomodoroShortBreak : pomodoroLongBreak) * 60;

  const isRunning = hydrated && timerState === "running";
  const now = useSecond(isRunning);
  const length = savedLength ?? own;
  const timeLeft = isRunning && endsAt !== null ? (now ? secondsLeft(endsAt, now) : length) : (savedLeft ?? own);
  const ends = isRunning && endsAt !== null ? new Date(endsAt) : null;
  const progress = hydrated ? Math.min(1, Math.max(0, 1 - timeLeft / Math.max(length, timeLeft, 1))) : 0;

  const [minutesDraft, setMinutesDraft] = useState<string | null>(null);

  const toggleTimer = () => {
    setMinutesDraft(null);
    if (isRunning) return setTimerState("paused");
    if (!savedLeft) setTimeLeft(own);
    setTimerState("running");
  };
  const switchMode = (next: PomodoroMode) => {
    setMinutesDraft(null);
    setMode(next);
  };
  const commitMinutes = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) setTimeLeft(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, parsed)) * 60);
  };
  const minutesShown = minutesDraft ?? String(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.ceil(timeLeft / 60))));

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className={cn(PAGE, "space-y-8")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage art="focus" title="جلسة تركيز" lit={completedSessions} className="sm:min-h-[28rem]">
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
                <Button variant="bare" onClick={() => setActiveTask(null)} className="tap-area rounded-control p-1" aria-label="إلغاء الارتباط بالمهمة">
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

            {ends && (
              <p className="mt-3 text-body text-white/90">
                {mode === "focus" ? "تخلص" : "ترجع"} <b className="nums text-white">{formatMinutes(ends.getHours() * 60 + ends.getMinutes())}</b>. اقفل جوالك وارتاح منه، الوقت محسوب.
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button data-fennec="focus-start" size="lg" onClick={toggleTimer} variant="picture" className="px-7">
                {isRunning ? <Pause className="fill-current" aria-hidden /> : <Play className="fill-current" aria-hidden />}
                {isRunning ? "وقّف" : "ابدأ"}
              </Button>
              <IconButton label="إعادة الضبط" onClick={() => setTimeLeft(null)} className="text-white hover:bg-white/15">
                <RotateCcw aria-hidden />
              </IconButton>
              <IconButton label={muted ? "تشغيل الصوت" : "كتم الصوت"} onClick={() => setMuted(!muted)} className="text-white hover:bg-white/15">
                {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
              </IconButton>
              {hydrated && !isRunning && (
                <div className="flex items-center gap-2 text-small font-bold text-white">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={MIN_MINUTES}
                    max={MAX_MINUTES}
                    step={1}
                    value={minutesShown}
                    onChange={(e) => {
                      const next = e.target.value.replace(/[^\d]/g, "");
                      setMinutesDraft(next);
                      commitMinutes(next);
                    }}
                    onBlur={() => setMinutesDraft(null)}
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
