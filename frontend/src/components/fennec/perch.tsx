"use client";

import dynamic from "next/dynamic";

/** فطن on the edge of a box (perch-canvas.tsx). He is a picture, so he comes after the page, not with it. */
export const FennecPerch = dynamic(() => import("@/components/fennec/perch-canvas"), { ssr: false });
