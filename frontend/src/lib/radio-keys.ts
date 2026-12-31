import type { KeyboardEvent } from "react";

/** Arrows move the choice inside a group of `role="radio"` buttons, as every radio group does. In Arabic the next one is to the left. */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key];
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = all[(at + step + all.length) % all.length];
  next.focus();
  next.click();
}

/** One Tab stop for the group: the chosen one, or the first. */
export const radioTab = (chosen: boolean, first: boolean, none: boolean) => (chosen || (none && first) ? 0 : -1);
