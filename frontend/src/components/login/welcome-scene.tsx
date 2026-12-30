"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FennecPerch } from "@/components/fennec/perch";
import { Scene } from "@/components/look/scene";
import { cn } from "@/lib/utils";

/** فطن at the foot of his mountain, under the sky of the hour it is. He looks away while a password is typed. */
export function WelcomeScene({ away, className, children }: { away: boolean; className?: string; children?: ReactNode }) {
  const [minute, setMinute] = useState(560);
  useEffect(() => {
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's own clock, known only in the browser
    setMinute(now.getHours() * 60 + now.getMinutes());
  }, []);
  const sun = Math.min(0.94, Math.max(0.06, (minute - 300) / 1110));
  return (
    <Scene minute={minute} sun={sun} band className={cn("[--land-min:52rem]", className)}>
      {children}
      <FennecPerch edge="floor" size={150} from={0.12} to={0.55} idle={away ? "happy" : "neutral"} className="max-lg:bottom-[3.7rem] lg:[[data-look=desert]_&]:bottom-6" />
    </Scene>
  );
}
