"use client";

import dynamic from "next/dynamic";
import { PageName } from "@/components/page-name";

// not part of the first load: it is for the presses after it
const RouteProgress = dynamic(() => import("@/components/route-progress").then((m) => m.RouteProgress), { ssr: false });
const PrepareSpaces = dynamic(() => import("@/components/route-progress").then((m) => m.PrepareSpaces), { ssr: false });

export function RouteProgressHost() {
  return (
    <>
      <PageName />
      <RouteProgress />
      <PrepareSpaces />
    </>
  );
}
