import type { ReactNode } from "react";
import { FennecFigure } from "@/components/fennec/figure";
import css from "./camp.module.css";

/** The end of the road: the camp at night, فطن asleep by the fire. */
export function Camp({ children }: { children: ReactNode }) {
  return (
    <section className={css.camp}>
      <div className="relative z-2 mx-auto max-w-5xl px-5 text-center">{children}</div>
      <div className={css.scene} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer */}
        <img src="/landing/road/tent.webp" alt="" width={1269} height={535} loading="lazy" className={css.tent} />
        <div className={css.sand} />
        <FennecFigure pose="sleep" mood="sleepy" size={104} className={css.fox} />
      </div>
    </section>
  );
}
