"use client";

import { useEffect } from "react";
import { installErrorReporter } from "@/lib/error-reporter";

/** Mounted once in the root layout: uncaught errors reach the admin dashboard. */
export function ErrorReporterHost() {
  useEffect(() => {
    installErrorReporter();
  }, []);
  return null;
}
