"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Fennec } from "@/components/fennec/fennec";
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
      <div className="absolute bottom-0 end-[8%] h-28 w-36 lg:h-44 lg:w-52 [[data-look=desert]_&]:bottom-6" aria-hidden>
        <Fennec mood={away ? "happy" : undefined} className="absolute -bottom-3 left-0 w-full lg:-bottom-5" />
      </div>
    </Scene>
  );
}
