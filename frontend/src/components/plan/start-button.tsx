"use client";

import { Play } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ds/button";
import { useStartSession } from "@/lib/study-session";
import type { PlanTask } from "@/store/planStore";

/** «ابدأ» on a study session: opens the course's lecture, or the timer when it has none. */
export function StartButton({ task, sessionKey, children = "ابدأ", ...props }: Omit<ButtonProps, "onClick" | "loading"> & { task: PlanTask; sessionKey: string }) {
  const { start, opening } = useStartSession();
  return (
    <Button {...props} loading={opening} onClick={() => void start(task, sessionKey)}>
      {!opening && <Play className="size-3.5 fill-current" aria-hidden />}
      {children}
    </Button>
  );
}
