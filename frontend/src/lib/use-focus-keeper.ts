"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/auth-provider";
import { formatMinutes } from "@/lib/agenda";
import { dayKey } from "@/lib/day";
import { logPomodoroSession } from "@/lib/pomodoro";
import { finishSession } from "@/lib/study-session";
import { toast } from "@/lib/toast";
import { feel } from "@/store/fennecStore";
import { usePomodoroStore, type FinishedPeriod } from "@/store/pomodoroStore";

/** Seen this soon after it ended, the student was there: a sound, not a note. */
const FRESH_MS = 5000;

/**
 * Settles the focus timer when its end has passed: at that moment if the page
 * is awake, or when the student comes back to it, however late. What it
 * credits is what really ended, with the time it ended at.
 */
function useFocusKeeper(): void {
  const { user, loading } = useAuth();
  const uid = loading ? null : (user?.uid ?? null);
  const endsAt = usePomodoroStore((s) => s.endsAt);

  useEffect(() => {
    if (!uid) return;
    const store = usePomodoroStore;
    const owner = store.getState().ownerUid;
    if (owner && owner !== uid) store.getState().resetTimer(uid);
    else if (!owner) store.setState({ ownerUid: uid });

    const settle = () => {
      // another tab may have settled it already
      void store.persist.rehydrate();
      const done = store.getState().finish();
      if (done) credit(done);
    };
    settle();
    const wait = endsAt === null ? null : window.setTimeout(settle, Math.max(0, endsAt - Date.now()) + 50);
    const back = () => document.visibilityState === "visible" && settle();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => {
      if (wait !== null) window.clearTimeout(wait);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
    };
  }, [uid, endsAt]);
}

/** Mounted once for the whole app (components/focus-keeper-host.tsx). */
export function FocusKeeper() {
  useFocusKeeper();
  return null;
}

function credit({ mode, task, minutes, endedAt }: FinishedPeriod): void {
  const at = new Date(endedAt);
  const clock = formatMinutes(at.getHours() * 60 + at.getMinutes());
  const late = Date.now() - endedAt > FRESH_MS;
  if (mode === "focus") {
    if (task?.planTaskKey) finishSession(task.planTaskKey);
    void logPomodoroSession({
      courseCode: task?.courseCode ?? "",
      courseName: task?.courseName ?? task?.title ?? "مذاكرة عامة",
      duration: minutes,
      type: "focus",
      date: dayKey(at),
      completedAt: at.toISOString(),
    }).catch((err) => console.error("[pomodoro] logPomodoroSession failed:", err));
    feel("proud", { ms: 2200 });
    toast.success(late ? `خلصت جلسة تركيزك ${clock}، وسجّلتها لك.` : "كفو، خلصت جلسة تركيزك. ارتاح شوي.");
  } else {
    feel("listen", { ms: 2200 });
    toast.info(late ? `خلصت استراحتك ${clock}.` : "خلصت الاستراحة. نكمل؟");
  }
  if (!late && !usePomodoroStore.getState().muted) chime();
}

/** Two soft notes with the Web Audio API; silent where the browser wants a press first. */
function chime(): void {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    [880, 660].forEach((freq, i) => {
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
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch {
    /* audio is blocked here */
  }
}
