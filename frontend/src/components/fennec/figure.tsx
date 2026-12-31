"use client";

import dynamic from "next/dynamic";
import type { PoseName } from "@/lib/fennec-pose";
import type { Mood } from "@/store/fennecStore";
import { cn } from "@/lib/utils";

const SpotCanvas = dynamic(() => import("@/components/fennec/spot-canvas"), { ssr: false });

/**
 * فطن standing alone, where a page has nothing else to show. Hidden on a page
 * whose opening picture is his (globals.css), so he is never there twice.
 */
export function FennecFigure({ mood = "neutral", pose, size = 116, className }: { mood?: Mood; pose?: PoseName; size?: number; className?: string }) {
  return (
    <div data-fennec-figure aria-hidden className={cn("flex w-fit justify-center", className)} style={{ width: size * 1.5, height: size * 1.16 }}>
      <SpotCanvas mood={mood} pose={pose ?? (mood === "sleepy" ? "sleep" : mood === "proud" ? "wave" : "sit")} size={size} />
    </div>
  );
}
