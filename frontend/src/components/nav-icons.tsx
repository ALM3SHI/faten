import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import css from "./nav-icons.module.css";

type Props = { className?: string };
const Icon = ({ className, children }: Props & { children: ReactNode }) => (
  <svg viewBox="0 0 32 32" className={cn(css.icon, className)} aria-hidden>
    {children}
  </svg>
);

/** «اليوم»: the sun comes up. */
export const TodayIcon = ({ className }: Props) => (
  <Icon className={className}>
    <g className={css.sun}>
      <circle className={css.tone} cx="16" cy="18" r="6.5" />
      <path className={css.line} d="M16 6v3M6.5 10l2 2M25.5 10l-2 2" />
    </g>
    <path className={css.line} d="M3 24h26M8 28.5h16" />
  </Icon>
);

/** «وقتي»: the week fills in. */
export const TimeIcon = ({ className }: Props) => (
  <Icon className={className}>
    <path className={css.tone} d="M5 13h22v10a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5Z" />
    <path className={css.solid} d="M10 5h12a5 5 0 0 1 5 5v3H5v-3a5 5 0 0 1 5-5Z" />
    <g className={css.solid}>
      <rect className={css.cell} x="20" y="16" width="4" height="4" rx="1.2" />
      <rect className={css.cell} x="14" y="16" width="4" height="4" rx="1.2" />
      <rect className={css.cell} x="8" y="16" width="4" height="4" rx="1.2" />
      <rect className={css.cell} x="20" y="22" width="4" height="4" rx="1.2" />
    </g>
  </Icon>
);

/** «فطن»: his ears go up. */
export const FatenIcon = ({ className }: Props) => (
  <Icon className={className}>
    <path className={cn(css.tone, css.earA)} d="M7 17C1 12 1 5 4 2C10 5 14 10 14 15Z" />
    <path className={cn(css.tone, css.earB)} d="M25 17C31 12 31 5 28 2C22 5 18 10 18 15Z" />
    <path className={css.solid} d="M16 12c7 0 11 4 11 8c0 3-6 5-8 7c-2 2-4 2-6 0c-2-2-8-4-8-7c0-4 4-8 11-8Z" />
    <circle className={css.eyeDot} cx="11.5" cy="20" r="1.8" />
    <circle className={css.eyeDot} cx="20.5" cy="20" r="1.8" />
  </Icon>
);

/** «معدّلي»: the flag on the way up. */
export const RecordIcon = ({ className }: Props) => (
  <Icon className={className}>
    <path className={css.tone} d="M3 27L12 13l6 7 5-8 6 15Z" />
    <path className={css.line} d="M3 27L12 13l6 7 5-8 6 15Z" />
    <path className={cn(css.line, css.flag)} d="M23 11V3.500l6 2.500-6 2.500" />
  </Icon>
);
