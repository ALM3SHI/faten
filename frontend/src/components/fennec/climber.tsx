"use client";

import dynamic from "next/dynamic";

/** فطن on the path to the target (climber-canvas.tsx), loaded after the page. */
export const Climber = dynamic(() => import("@/components/fennec/climber-canvas"), { ssr: false });
