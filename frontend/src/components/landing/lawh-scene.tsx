"use client";

/**
 * The landing page's scene: a student's desk in an old Hijazi house, and the
 * «لوح», the wooden tablet pupils wrote the day's lesson on, washed, and wrote
 * again. Here it carries the real app: as the page scrolls the camera moves in,
 * and each hour of the day is washed off and written anew.
 *
 * The words scroll in the normal flow over a sticky picture, so they are always
 * in the page, selectable and readable, whatever the picture is doing.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import css from "./lawh-scene.module.css";

export interface Hour {
  id: string;
  time: string;
  half: string;
  title: string;
  text: string;
  points: string[];
  alt: string;
  href: string;
  cta: string;
}

export function LawhScene({ hours, hero }: { hours: Hour[]; hero: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  // 0 the whole room · 1 the washed tablet · 2… one hour each
  const [shot, setShot] = useState(0);

  useEffect(() => {
    const steps = [...(flow.current?.querySelectorAll("[data-step]") ?? [])];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setShot(Number((e.target as HTMLElement).dataset.step));
      },
      // whichever step crosses the middle of the screen
      { rootMargin: "-50% 0px -50% 0px" },
    );
    steps.forEach((s) => io.observe(s));
    const el = stage.current;
    const rest = new IntersectionObserver(([e]) => el?.toggleAttribute("data-rest", !e.isIntersecting));
    if (el) rest.observe(el);
    return () => {
      io.disconnect();
      rest.disconnect();
    };
  }, []);

  // A mouse leans the view a little: the desk moves, the wall behind it doesn't.
  useEffect(() => {
    const el = stage.current;
    if (!el || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let frame = 0;
    const lean = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--mx", String(1 - (2 * e.clientX) / window.innerWidth));
        el.style.setProperty("--my", String(1 - (2 * e.clientY) / window.innerHeight));
      });
    };
    window.addEventListener("pointermove", lean, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", lean);
    };
  }, []);

  // what the tablet shows: today's screen in the wide shot, nothing once it is washed
  const written = shot === 0 ? 0 : shot - 2;

  return (
    <div className={css.scene}>
      <div ref={stage} className={css.stage} data-shot={shot}>
        <div className={css.camera}>
          <div className={css.room} />
          <div className={css.light} />
          <div className={css.desk}>
            <div className={css.face}>
              {hours.map((h, i) =>
                // the one showing and the next one: the rest are not downloaded yet
                i <= Math.max(written, 0) + 1 ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer
                  <img
                    key={h.id}
                    src={`/landing/scene/lawh-${h.id}.webp`}
                    alt={i === written ? h.alt : ""}
                    width={680}
                    height={1300}
                    decoding="async"
                    data-on={i === written ? "" : undefined}
                    className={css.screen}
                  />
                ) : null,
              )}
            </div>
          </div>
          <div className={css.lamp} />
        </div>
      </div>

      <div ref={flow} className={css.flow}>
        <div data-step={0}>{hero}</div>

        <section id="day" aria-labelledby="day-title">
          <div data-step={1} className={css.step}>
            <Words>
              <h2 id="day-title" className="text-title font-bold wide:text-poster">يومك مع فطن</h2>
              <p className="mt-3 text-body text-ink-muted wide:text-lead">
                زمان كان الطالب يكتب درسه على اللوح، ولما يحفظه يغسله ويكتب الجديد. فطن على نفس الفكرة: لوح واحد، وكل ساعة عليه اللي تحتاجه.
              </p>
            </Words>
          </div>
          {hours.map((h, i) => (
            <article key={h.id} data-step={i + 2} className={css.step}>
              <Words>
                <p className="flex items-baseline gap-2 text-small font-bold text-info-ink wide:text-heading">
                  <span className="nums">{h.time}</span> {h.half}
                </p>
                <h3 className="mt-1 text-heading font-bold text-balance wide:mt-2 wide:text-scene">{h.title}</h3>
                <p className="mt-2 text-small text-ink-muted wide:mt-4 wide:text-lead">{h.text}</p>
                <ul className={cn("mt-3 space-y-1.5 wide:mt-5 wide:space-y-2.5", css.points)}>
                  {h.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-small font-semibold wide:text-body">
                      <Check className="mt-1 size-4 shrink-0 text-info-ink" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={h.href} className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-control font-bold text-info-ink hover:underline focus-ring wide:mt-5">
                  {h.cta} <ArrowLeft className="size-4" aria-hidden />
                </Link>
              </Words>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}

/** On a phone the words are a card under the tablet; on a wide screen they are on the wall beside it. */
function Words({ children }: { children: ReactNode }) {
  return (
    <div className="container mx-auto max-w-6xl px-3 wide:px-5">
      <div className="rounded-card border border-line bg-surface p-5 shadow-card wide:w-[44%] wide:border-0 wide:bg-transparent wide:p-0 wide:shadow-none">{children}</div>
    </div>
  );
}

export const heroClass = css.hero;
export const headlineClass = css.headline;
export const riseClass = css.rise;
