/**
 * Shared option catalogs for the Smart Preferences UI.
 * Both the modal grids and the compact summary chips look options up here
 * so labels stay in sync.
 */

import type {
  EnergyPeak,
  TaskStrategy,
  DayOff,
  ProfilePreferences,
} from "@/store/profileStore";

export interface OptionMeta<V extends string> {
  value: V;
  titleAr: string;
  subtitleAr: string;
}

export const PEAK_OPTIONS: OptionMeta<EnergyPeak>[] = [
  { value: "morning",  titleAr: "صباحي",      subtitleAr: "6 ص – 12 ظ" },
  { value: "afternoon",  titleAr: "مسائي",      subtitleAr: "12 ظ – 6 م" },
  { value: "night",  titleAr: "كائن ليلي",  subtitleAr: "9 م – 2 ص" },
];

export const STRATEGY_OPTIONS: OptionMeta<TaskStrategy>[] = [
  { value: "eat_frog",  titleAr: "ابدأ بالصعب أولاً", subtitleAr: "" },
  { value: "snowball",  titleAr: "ابدأ بالسهل أولاً", subtitleAr: "" },
];

/** User-facing Arabic label for a stored task strategy value. */
export function strategyLabelAr(value: TaskStrategy | string): string {
  return findOption(STRATEGY_OPTIONS, value as TaskStrategy)?.titleAr ?? value;
}

export const FOCUS_OPTIONS = [25, 30, 45, 50];
export const SHORT_BREAK_OPTIONS = [5, 10, 15];
export const LONG_BREAK_OPTIONS = [15, 20, 30];

export const DAY_OFF_OPTIONS: { value: DayOff; label: string }[] = [
  { value: "sunday",    label: "الأحد" },
  { value: "monday",    label: "الإثنين" },
  { value: "tuesday",   label: "الثلاثاء" },
  { value: "wednesday", label: "الأربعاء" },
  { value: "thursday",  label: "الخميس" },
  { value: "friday",    label: "الجمعة" },
  { value: "saturday",  label: "السبت" },
  { value: "none",      label: "بدون" },
];

function findOption<V extends string>(
  list: OptionMeta<V>[],
  value: V,
): OptionMeta<V> | undefined {
  return list.find((o) => o.value === value);
}

/**
 * Build the chips shown on the compact summary card.
 * Labels only — ordered to match the modal sections.
 */
export function summarizePreferences(p: ProfilePreferences): string[] {
  const peak = findOption(PEAK_OPTIONS, p.energyPeak);
  const strategy = findOption(STRATEGY_OPTIONS, p.taskStrategy);
  const day = DAY_OFF_OPTIONS.find((d) => d.value === p.dayOff);

  return [
    peak?.titleAr,
    strategy?.titleAr,
    `${p.pomodoroFocus} د`,
    day ? `راحة: ${day.label}` : undefined,
  ].filter(Boolean) as string[];
}
