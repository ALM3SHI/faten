import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FennecHome } from "@/components/fennec/home";
import { STAGE_ART, type StageArt } from "@/components/look/stage-art";
import css from "./stage.module.css";

/**
 * How a page opens: its own painting, its title, the one thing the student came
 * to know, and a floor for فطن.
 */
export function Stage({
  art,
  title,
  text,
  children,
  className,
}: {
  art: StageArt;
  title: string;
  text?: ReactNode;
  /** The page's main fact and its one action. */
  children?: ReactNode;
  className?: string;
}) {
  // one picture for each look: the stylesheet picks, so only that one is loaded
  const url = (look: string, small = "") => `url(/look/pages/${art}-${look}${small}.webp)`;
  return (
    <header
      data-stage
      className={cn(css.stage, "flex min-h-[23rem] flex-col rounded-dialog px-5 pt-6 pb-28 shadow-card sm:min-h-[20rem] sm:px-8 sm:pt-8 sm:pb-24", className)}
      style={
        {
          "--sky-faten": STAGE_ART[art],
          "--faten": url("faten"),
          "--faten-small": url("faten", "-s"),
          "--desert": url("desert"),
          "--desert-small": url("desert", "-s"),
        } as CSSProperties
      }
    >
      <div aria-hidden className={css.picture} />
      <div className="sm:max-w-[58%]">
        <h1 className="text-title font-extrabold text-balance">{title}</h1>
        {text && <p className="mt-1.5 text-body text-white/90">{text}</p>}
        {children && <div className="mt-5">{children}</div>}
      </div>
      <FennecHome from={0.42} to={0.92} className="bottom-1" />
    </header>
  );
}
