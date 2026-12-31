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

/** «موادي»: the books, one leaning. */
export const CoursesIcon = ({ className }: Props) => (
  <Icon className={className}>
    <rect className={css.tone} x="4" y="6" width="8" height="21" rx="2" />
    <rect className={css.line} x="4" y="6" width="8" height="21" rx="2" />
    <path className={css.line} d="M4 12h8" />
    <path className={cn(css.solid, css.book)} d="M16.600 9.300l3.900-1.300a1.600 1.600 0 0 1 2 1l5.900 16.600a1.600 1.600 0 0 1-1 2l-3.900 1.300a1.600 1.600 0 0 1-2-1L15.600 11.300a1.600 1.600 0 0 1 1-2Z" />
  </Icon>
);

/** «فطن»: the brand's own fox (components/fennec/fennec.tsx) in two tones. His ears go up. */
export const FatenIcon = ({ className }: Props) => (
  <Icon className={className}>
    <svg x="1" y="0" width="30" height="30" viewBox="0 0 240 240" overflow="visible">
      <g className={css.earA}>
        <path className={css.solid} d="M52 146C12 112 0 54 16 16C19 8 28 6 35 11C80 40 108 84 106 128Z" />
        <path className={css.inner} d="M64 134C34 106 25 66 31 38C32 33 37 32 41 35C70 58 90 92 92 126Z" />
      </g>
      <g className={css.earB}>
        <path className={css.solid} d="M188 146C228 112 240 54 224 16C221 8 212 6 205 11C160 40 132 84 134 128Z" />
        <path className={css.inner} d="M176 134C206 106 215 66 209 38C208 33 203 32 199 35C170 58 150 92 148 126Z" />
      </g>
      <path className={css.solid} d="M120 100C168 100 200 126 206 162C209 182 188 188 170 202C152 216 136 226 120 226C104 226 88 216 70 202C52 188 31 182 34 162C40 126 72 100 120 100Z" />
      <path className={css.muzzle} d="M34 168C35 184 54 190 70 202C88 216 104 226 120 226C136 226 152 216 170 202C186 190 205 184 206 168C196 182 176 189 158 187C138 185 132 171 120 171C108 171 102 185 82 187C64 189 44 182 34 168Z" />
      <g className={css.paper}>
        <ellipse cx="87" cy="157" rx="15" ry="18" />
        <ellipse cx="153" cy="157" rx="15" ry="18" />
      </g>
      <path className={css.solid} d="M106 184C106 178 134 178 134 184C134 192 127 199 120 199C113 199 106 192 106 184Z" />
    </svg>
  </Icon>
);

/** «معدّلي»: a line going up along its road, and where it has got to. */
export const RecordIcon = ({ className }: Props) => (
  <Icon className={className}>
    <path className={css.tone} d="M3 27v-5.500C8 21.500 9.500 16 14.500 16S20 8.500 25 8v19Z" />
    <path className={css.line} d="M3 21.500C8 21.500 9.500 16 14.500 16S20 8.500 25 8" />
    <path className={css.line} d="M3 28h4.500M12.500 28H17M22 28h7" />
    <circle className={cn(css.solid, css.here)} cx="25.500" cy="7.500" r="4.200" />
  </Icon>
);
