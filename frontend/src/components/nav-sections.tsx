"use client";

import type { ComponentType } from "react";
import { CoursesIcon, FatenIcon, RecordIcon, TimeIcon, TodayIcon } from "@/components/nav-icons";
import { SECTIONS, sectionHref, type SectionId } from "@/lib/nav";

export const SECTION_ICONS: Record<SectionId, ComponentType<{ className?: string }>> = {
  today: TodayIcon,
  time: TimeIcon,
  courses: CoursesIcon,
  faten: FatenIcon,
  record: RecordIcon,
};

const LINKS = SECTIONS.map((s) => ({ ...s, href: sectionHref(s), Icon: SECTION_ICONS[s.id] }));

/** The space links, each pointing at its hub. */
export function useSectionLinks() {
  return LINKS;
}
