import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { FennecHome } from "@/components/fennec/home";
import { STAGE_ART, type StageArt } from "@/components/look/stage-art";
import css from "./stage.module.css";

/** What holds a painting: white words on it, and the picture behind them. */
export const onStage = css.stage;

/** Where the painted pond's lamps are, in percent of the picture: centre and radii. */
const LAMPS = [
  { x: 15.9, y: 77.7, rx: 4.6, ry: 9.6 },
  { x: 21.6, y: 74.9, rx: 3.6, ry: 7.6 },
  { x: 28.1, y: 71.3, rx: 2.7, ry: 5.4 },
  { x: 44.9, y: 85.6, rx: 4.2, ry: 6.4 },
];

/** A page's painting, filling its (onStage) box. */
export function StagePicture({ art, lit }: { art: StageArt; /** The focus pond: how many of its lamps burn. */ lit?: number }) {
  // one picture for each look: the stylesheet picks, so only that one is loaded
  const file = (name: string) => (look: string, small = "") => `url(/look/pages/${name}-${look}${small}.webp)`;
  const url = file(lit === undefined ? art : "pond");
  const lamps = file(art);
  return (
    <div
      aria-hidden
      className={css.picture}
      style={{ "--sky-faten": STAGE_ART[art], "--faten": url("faten"), "--faten-small": url("faten", "-s"), "--desert": url("desert"), "--desert-small": url("desert", "-s") } as CSSProperties}
    >
      {lit !== undefined && (
        <div className={css.lamps} data-lamps={Math.min(lit, LAMPS.length)}>
          {LAMPS.map((l, i) => (
            <i
              key={i}
              className={css.lamp}
              data-lit={i < lit ? "" : undefined}
              style={{ "--x": `${l.x}%`, "--y": `${l.y}%`, "--rx": `${l.rx}%`, "--ry": `${l.ry}%`, "--lamps-faten": lamps("faten"), "--lamps-desert": lamps("desert") } as CSSProperties}
            />
          ))}
        </div>
      )}
    </div>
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
  lit,
  className,
}: {
  art: StageArt;
  title: string;
  text?: ReactNode;
  /** The page's main fact and its one action. */
  children?: ReactNode;
  /** The focus page: sessions finished today, as lamps on its pond. */
  lit?: number;
  className?: string;
}) {
  return (
    <header
      data-stage
      className={cn(css.stage, "flex min-h-36 flex-col justify-center rounded-dialog px-5 py-5 shadow-card sm:min-h-52 sm:px-8 sm:py-6", className)}
    >
      <StagePicture art={art} lit={lit} />
      <div className="sm:max-w-[54%]">
        <h1 className="text-title font-extrabold text-balance">{title}</h1>
        {text && <p className="mt-1.5 text-body text-white/90">{text}</p>}
        {children && <div className="mt-5">{children}</div>}
      </div>
      {/* beside the words on a wide window, where he costs no room; a phone's strip is the words' */}
      <div className="pointer-events-none absolute inset-x-0 bottom-1 hidden sm:block"><FennecHome from={0.33} to={0.42} /></div>
    </header>
  );
}
