"use client";

import dynamic from "next/dynamic";

/** فطن leading the way on the plan (route-guide-canvas.tsx), loaded with the first route. */
export const RouteGuide = dynamic(() => import("@/components/map/route-guide-canvas"), { ssr: false });
