"use client";

import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth-provider";

// A focus session ends wherever the student is by then: in a lesson, in the
// chat. Downloaded only for signed-in students.
const FocusKeeper = dynamic(() => import("@/lib/use-focus-keeper").then((m) => m.FocusKeeper), { ssr: false });

export function FocusKeeperHost() {
  const { user } = useAuth();
  return user ? <FocusKeeper /> : null;
}
