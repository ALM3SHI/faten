"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TAB_CLASS, Tabs, type TabItem } from "@/components/ui/tab-list";

export type PanelTab = TabItem;

/**
 * One card that holds several related panels behind tabs. Inactive panels
 * are not mounted, so a panel's data and code load the first time it opens.
 */
export function PanelTabs({
  tabs,
  label,
  className,
  defaultValue,
  value: held,
  onChange,
}: {
  tabs: PanelTab[];
  /** Accessible name for the tab list, e.g. "تحليل المعدل والدراسة". */
  label: string;
  className?: string;
  defaultValue?: string;
  /** The open tab, when the page opens one itself. */
  value?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue ?? tabs[0]?.value ?? "");
  return (
    <Card className={cn("border border-line bg-surface shadow-card rounded-card border-line p-4 md:p-5 gap-0", className)}>
      <Tabs
        tabs={tabs}
        value={held ?? value}
        onChange={onChange ?? setValue}
        label={label}
        className="gap-4"
        listClassName="flex gap-1 p-1 rounded-control bg-surface-sunken border border-line overflow-x-auto no-scrollbar"
        tabClassName={TAB_CLASS}
      />
    </Card>
  );
}
