"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ds/button";

export interface Player {
  /** The step on screen, from 0; -1 = not started (only with `idle`). */
  at: number;
  playing: boolean;
  first: boolean;
  last: boolean;
  go: (step: number) => void;
  next: () => void;
  back: () => void;
  toggle: () => void;
  restart: () => void;
}

/** Long enough to read what a step says before the next one. */
export const readingTime = (text: string | undefined, least = 1600) => Math.min(9000, Math.max(least, (text ?? "").length * 60));

/**
 * One way to go through anything step by step: by hand, or played. Playing
 * stops by itself at the end. `wait` is how long the step on screen stays.
 */
export function usePlayer(count: number, wait: (step: number) => number, idle = false): Player {
  const start = idle ? -1 : 0;
  const [at, setAt] = useState(start);
  const [playing, setPlaying] = useState(false);
  const end = count - 1;
  const running = playing && at < end;
  const ms = wait(at);
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setAt((k) => Math.min(end, k + 1)), at < 0 ? 0 : ms);
    return () => window.clearTimeout(t);
  }, [running, at, end, ms]);
  return {
    at,
    playing: running,
    first: at <= start,
    last: at >= end,
    go: (step) => {
      setPlaying(false);
      setAt(step);
    },
    next: () => {
      setPlaying(false);
      setAt((k) => Math.min(end, k + 1));
    },
    back: () => {
      setPlaying(false);
      setAt((k) => Math.max(start, k - 1));
    },
    toggle: () => setPlaying(!running),
    restart: () => {
      setPlaying(false);
      setAt(start);
    },
  };
}

export function PlayerControls({ player: p, play = "تشغيل", next = "التالية" }: { player: Player; play?: string; next?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={p.back} disabled={p.first} aria-label="الخطوة السابقة">
        <ChevronRight aria-hidden /> السابقة
      </Button>
      <Button size="sm" onClick={p.next} disabled={p.last} aria-label="الخطوة التالية">
        {next} <ChevronLeft aria-hidden />
      </Button>
      {p.last ? (
        <Button variant="quiet" size="sm" onClick={p.restart}>
          <RotateCcw aria-hidden /> من البداية
        </Button>
      ) : (
        <Button variant="quiet" size="sm" onClick={p.toggle} aria-pressed={p.playing}>
          {p.playing ? <Pause aria-hidden /> : <Play aria-hidden />} {p.playing ? "إيقاف" : play}
        </Button>
      )}
    </div>
  );
}
