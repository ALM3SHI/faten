import type { CSSProperties, ReactNode } from "react";
import { FennecHome } from "@/components/fennec/home";
import { cn } from "@/lib/utils";
import css from "./frame.module.css";

/**
 * A room of the building, close: a painted front (public/landing/…/frame.webp)
 * that grows with what is in it. Its roof is where فطن may stand; `home` makes
 * it his place when a phone has no ground to show.
 */
export function RoomFrame({ children, className, home = false, style }: { children: ReactNode; className?: string; home?: boolean; style?: CSSProperties }) {
  return (
    <div className={cn(css.room, className)} style={style}>
      <div className={css.front} aria-hidden />
      <div className={css.lamp} aria-hidden />
      <div className={css.roof} data-ledge="roof">
        {home && (
          <div className={css.home}>
            <FennecHome from={0.16} to={0.52} className="top-0" />
          </div>
        )}
      </div>
      <div className={css.open}>{children}</div>
    </div>
  );
}
