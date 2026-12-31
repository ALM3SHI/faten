import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FennecHome } from "@/components/fennec/home";
import { STAGE_ART, type StageArt } from "@/components/look/stage-art";
import css from "./stage.module.css";

/** What holds a painting: white words on it, and the picture behind them. */
export const onStage = css.stage;

/** A page's painting, filling its (onStage) box. */
export function StagePicture({ art }: { art: StageArt }) {
  // one picture for each look: the stylesheet picks, so only that one is loaded
  const url = (look: string, small = "") => `url(/look/pages/${art}-${look}${small}.webp)`;
  return (
    <div
      aria-hidden
      className={css.picture}
      style={{ "--sky-faten": STAGE_ART[art], "--faten": url("faten"), "--faten-small": url("faten", "-s"), "--desert": url("desert"), "--desert-small": url("desert", "-s") } as CSSProperties}
    />
  );
}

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
  return (
    <header
      data-stage
      className={cn(css.stage, "flex min-h-[15rem] flex-col rounded-dialog px-5 pt-5 pb-24 shadow-card sm:min-h-[15.5rem] sm:justify-center sm:px-8 sm:py-7", className)}
    >
      <StagePicture art={art} />
      <div className="sm:max-w-[54%]">
        <h1 className="text-title font-extrabold text-balance">{title}</h1>
        {text && <p className="mt-1.5 text-body text-white/90">{text}</p>}
        {children && <div className="mt-5">{children}</div>}
      </div>
      {/* beside the words on a wide window, under them on a phone */}
      <div className="pointer-events-none absolute inset-x-0 bottom-1 hidden sm:block"><FennecHome from={0.33} to={0.42} /></div>
      <div className="pointer-events-none absolute inset-x-0 bottom-1 sm:hidden"><FennecHome from={0.5} to={0.92} /></div>
    </header>
  );
}
