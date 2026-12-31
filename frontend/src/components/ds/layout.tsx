"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Page structure for design system v2: the page header (the one <h1>)
 * and section headers.
 */


/** The top of every page: one title, one line of context, one primary action. */
export function PageHeader({
  title,
  text,
  action,
  className,
}: {
  title: string;
  text?: string;
  /** The page's single primary action. */
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        <h1 className="text-title font-bold text-ink text-balance">{title}</h1>
        {text && <p className="mt-1 max-w-2xl text-body text-ink-muted">{text}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export function SectionHeader({
  title,
  text,
  action,
  className,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="text-heading font-bold text-ink">{title}</h2>
        {text && <p className="mt-0.5 text-small text-ink-muted">{text}</p>}
      </div>
      {action && <div className="shrink-0 text-small">{action}</div>}
    </div>
  );
}
