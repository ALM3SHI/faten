"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pageFor } from "@/lib/nav";

/** The tab, the history and a screen reader say which page this is, not only whose. */
export function PageName() {
  const pathname = usePathname();
  useEffect(() => {
    const label = pageFor(pathname)?.label;
    if (label) document.title = label === "فطن" ? label : `${label} · فطن`;
  }, [pathname]);
  return null;
}
