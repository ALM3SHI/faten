import type { ReactNode } from "react";
import { FennecFigure } from "@/components/fennec/figure";
import css from "./closing.module.css";

/** The end of the page: arch behind arch, and past the last one everything is clear. فطن is already there. */
export function Closing({ children }: { children: ReactNode }) {
  return (
    <section className={css.closing}>
      <div className={css.arches} aria-hidden>
        <FennecFigure pose="wave" mood="happy" size={112} className={css.fox} />
      </div>
      <div className={css.words}>{children}</div>
    </section>
  );
}
