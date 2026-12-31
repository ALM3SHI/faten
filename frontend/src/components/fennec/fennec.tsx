"use client";

/**
 * فطن: a fennec, the desert fox. «فطن» means quick-witted, and his ears are how
 * he answers: up when he listens, one folded while he thinks, down when it is
 * late. He is drawn here, not a picture, so he can look at the pointer, blink,
 * and wear the theme's colours.
 *
 * He appears where he does something: the brand mark, the day's sky, the chat,
 * a result. Not as decoration. The words beside him carry the meaning, so he
 * is hidden from screen readers.
 */
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { useFennec, type Mood } from "@/store/fennecStore";
import css from "./fennec.module.css";

const EYES = [
  { x: 87, lid: css.lidStart },
  { x: 153, lid: css.lidEnd },
];

export function Fennec({ mood, still = false, className }: { mood?: Mood; /** No blinking or looking around: small marks. */ still?: boolean; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const shared = useFennec((s) => s.mood);
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;

  useEffect(() => {
    const el = ref.current;
    if (!el || still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const look = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.66);
      const far = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, far / 180) * 5;
      el.style.setProperty("--look-x", `${(dx / far) * reach}px`);
      el.style.setProperty("--look-y", `${(dy / far) * reach}px`);
    };
    window.addEventListener("pointermove", look, { passive: true });
    const life = setInterval(() => {
      if (document.hidden) return;
      const act = Math.random() < 0.75 ? "data-blink" : "data-flick";
      el.setAttribute(act, "");
      setTimeout(() => el.removeAttribute(act), act === "data-blink" ? 130 : 420);
    }, 3200);
    return () => {
      window.removeEventListener("pointermove", look);
      clearInterval(life);
    };
  }, [still]);

  return (
    <svg ref={ref} viewBox="0 0 240 240" data-mood={mood ?? (still ? "neutral" : shared)} className={cn("block", css.fox, className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}fur`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--fox-fur)" />
          <stop offset="1" stopColor="var(--fox-fur-deep)" />
        </linearGradient>
        <linearGradient id={`${id}ear`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--fox-ear)" />
          <stop offset="1" stopColor="var(--fox-ear-deep)" />
        </linearGradient>
        {EYES.map(({ x }) => (
          <clipPath key={x} id={`${id}eye${x}`}>
            <ellipse cx={x} cy="160" rx="15.5" ry="18.5" />
          </clipPath>
        ))}
      </defs>
      <g className={css.head}>
        <g className={cn(css.ear, css.start)}>
          <path d="M52 146C12 112 0 54 16 16C19 8 28 6 35 11C80 40 108 84 106 128Z" fill={url("fur")} />
          <path d="M64 134C34 106 25 66 31 38C32 33 37 32 41 35C70 58 90 92 92 126Z" fill={url("ear")} />
          <path d="M31 38C32 33 37 32 41 35C70 58 90 92 92 126L78 130C74 94 58 60 31 38Z" fill="var(--fox-shade)" opacity="0.38" />
        </g>
        <g className={cn(css.ear, css.end)}>
          <path d="M188 146C228 112 240 54 224 16C221 8 212 6 205 11C160 40 132 84 134 128Z" fill={url("fur")} />
          <path d="M176 134C206 106 215 66 209 38C208 33 203 32 199 35C170 58 150 92 148 126Z" fill={url("ear")} />
          <path d="M209 38C208 33 203 32 199 35C170 58 150 92 148 126L162 130C166 94 182 60 209 38Z" fill="var(--fox-shade)" opacity="0.38" />
        </g>
        <path d="M120 100C168 100 200 126 206 162C209 182 188 188 170 202C152 216 136 226 120 226C104 226 88 216 70 202C52 188 31 182 34 162C40 126 72 100 120 100Z" fill={url("fur")} />
        <path d="M34 168C35 184 54 190 70 202C88 216 104 226 120 226C136 226 152 216 170 202C186 190 205 184 206 168C196 182 176 189 158 187C138 185 132 171 120 171C108 171 102 185 82 187C64 189 44 182 34 168Z" fill="var(--fox-muzzle)" />
        {EYES.map(({ x, lid }) => (
          <g key={x} className={css.eye}>
            <ellipse cx={x} cy="160" rx="15.5" ry="18.5" fill="#fff" />
            <g clipPath={url(`eye${x}`)}>
              <g className={css.pupil}>
                <ellipse cx={x} cy="161" rx="11" ry="14" fill="var(--fox-dark)" />
                <circle cx={x + 4} cy="155" r="4.2" fill="#fff" />
              </g>
              <rect className={cn(css.lid, lid)} x={x - 25} y="114" width="50" height="27" fill="var(--fox-lid)" />
            </g>
          </g>
        ))}
        <path className={css.closed} d="M73 164Q87 147 101 164M139 164Q153 147 167 164" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M111 187C111 183 129 183 129 187C129 192 124 197 120 197C116 197 111 192 111 187Z" fill="var(--fox-dark)" />
        <path className={css.smile} d="M110 204Q115 209 120 204Q125 209 130 204" fill="none" stroke="var(--fox-dark)" strokeWidth="3.2" strokeLinecap="round" />
        <path className={css.open} d="M107 202Q120 208 133 202Q131 218 120 218Q109 218 107 202Z" fill="var(--fox-dark)" />
      </g>
    </svg>
  );
}
