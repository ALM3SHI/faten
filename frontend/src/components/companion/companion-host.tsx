"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { NO_APP_NAV, isFocusPath } from "@/lib/nav";
import { normalizePath } from "@/lib/routes";
import { useCompanion } from "@/store/companionStore";

// He comes after the page: nothing on it waits for him.
const Companion = dynamic(() => import("@/components/companion/companion"), { ssr: false });

/** فطن himself, on every page of a signed-in student but the lesson (which gets their whole attention) and the admin's. */
export function CompanionHost() {
  const path = normalizePath(usePathname());
  const { user, loading } = useAuth();
  const mode = useCompanion((s) => s.mode);
  if (!user || mode === "off" || NO_APP_NAV.has(path) || isFocusPath(path) || path.startsWith("/admin")) return null;
  return <Companion ready={!loading} />;
}
