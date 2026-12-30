import { FennecPerch } from "@/components/fennec/perch";
import type { Hold } from "@/components/fennec/puppet";
import type { Mood } from "@/store/fennecStore";
import { cn } from "@/lib/utils";

/**
 * فطن standing alone, where a page has nothing else to show: he walks in and
 * sits, or sleeps when there is nothing to do. Hidden on a page whose opening
 * picture already has him (globals.css), so he is never there twice.
 */
export function FennecFigure({ mood = "neutral", hold, size = 116, className }: { mood?: Mood; hold?: Hold; size?: number; className?: string }) {
  return (
    <div data-fennec-figure aria-hidden className={cn("relative w-56 overflow-hidden", className)} style={{ height: Math.round(size * 1.22) }}>
      <FennecPerch edge="floor" hold={hold} idle={mood} nap={mood === "sleepy"} from={0.5} to={0.5} size={size} />
    </div>
  );
}
