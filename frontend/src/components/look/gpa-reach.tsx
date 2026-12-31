"use client";

/**
 * How the GPA stands and what is still open, in one picture.
 *
 *   • the road is the hours of the plan. فطن stands at the hours passed, and
 *     they never go back;
 *   • the line above it is the GPA through the terms, each term's own GPA a
 *     ring hanging from it;
 *   • the light area ahead is every GPA still reachable, and the dotted way
 *     the average that reaches the target.
 *
 * The words beside it say the same, so nothing depends on the picture. All
 * the sums are in lib/reach.ts.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ds/button";
import { HoursDialog, PlanHoursForm, TargetDialog } from "@/components/record/dialogs";
import { CountUp } from "@/components/sketch/count-up";
import { count } from "@/lib/format-date";
import { useLook } from "@/lib/look";
import { FRAME, drawReach, verdictOn, type Goal, type Standing, type TermPoint, type Verdict } from "@/lib/reach";
import { skyAt } from "@/lib/sky";
import { cn } from "@/lib/utils";
import { useProfileStore } from "@/store/profileStore";
import css from "./gpa-reach.module.css";

const Fox = dynamic(() => import("@/components/look/gpa-reach-fox"), { ssr: false });

/** What the picture says, in words: the answer, then what it takes. */
function words(v: Verdict, s: Standing, target: number, tried: boolean): { answer: string; how?: string; aside?: string } {
  const t = target.toFixed(2);
  const rest = s.left === null ? "" : count(s.left, "ساعة", "ساعات", "ساعتين");
  switch (v.kind) {
    case "fresh":
      return { answer: "معدلك يطلع بعد أول فصل.", how: target > 0 ? `هدفك ${t}، وكل الطريق قدامك.` : "حدّد هدفك من الحين، ونحسب لك وش يحتاج." };
    case "noTarget":
      return { answer: "وش المعدل اللي تبي تتخرج فيه؟", how: s.left === null ? "حدّده، ونحسب لك وش يحتاج." : `تقدر توصل لين ${v.best.toFixed(2)}.` };
    case "noPlan":
      return { answer: "كم ساعة خطتك؟", how: `بدونها ما نقدر نقول لك وش يحتاج هدفك ${t}.` };
    case "reach":
      return {
        answer: v.hard ? `هدفك ${t} ممكن، ويبغاله شد حيل.` : `هدفك ${t} قدّامك.`,
        how: `تحتاج متوسط ${v.need.toFixed(2)} في اللي باقي لك، ${rest}.`,
        aside: tried ? undefined : v.alone !== null ? `ولو جبت ${v.alone.toFixed(2)} هذا الفصل، توصله بنهايته.` : v.termBest !== null ? `هذا الفصل لحاله يوصّلك ${v.termBest.toFixed(2)} بالكثير.` : undefined,
      };
    case "far":
      return {
        answer: `أعلى معدل تقدر توصله ${v.best.toFixed(2)}.`,
        how: v.goals.length ? `الباقي ما يكفي لـ ${t}. هذي تقدر عليها:` : `الباقي ما يكفي لـ ${t}. كل درجة ترفعها تفرق.`,
      };
    case "there":
      return {
        answer: `وصلت هدفك ${t}.`,
        how: v.safe ? "ومحفوظ لك لين تتخرج، بس كمّل ساعاتك." : v.keep !== null ? `حافظ عليه: يكفيك متوسط ${v.keep.toFixed(2)}${rest ? ` في اللي باقي لك، ${rest}` : " وفوق"}.` : undefined,
      };
    case "done":
      return { answer: "خلّصت ساعات خطتك.", how: v.short > 0.004 ? `وقفت قبل هدفك ${t} بـ ${v.short.toFixed(2)}.` : target > 0 ? `ووصلت هدفك ${t}. مبروك!` : "مبروك!" };
  }
}

export function GpaReach({ standing, terms, target, tried, label = "معدلك", children, className }: { standing: Standing; terms: readonly TermPoint[]; target: number; /** The standing at the end of this term, with the grades being tried. */ tried?: Standing; label?: string; children?: ReactNode; className?: string }) {
  const look = useLook((s) => s.look);
  const sync = useLook((s) => s.sync);
  useEffect(sync, [sync]);
  const setGoals = useProfileStore((s) => s.setGoals);
  const answer = useRef<HTMLParagraphElement>(null);
  const id = useId();

  const from = tried ?? standing;
  const verdict = verdictOn(from, target);
  const say = words(verdict, from, target, !!tried);
  const there = verdict.kind === "there" || (verdict.kind === "done" && verdict.short <= 0.004);
  const pick = (g: Goal) => {
    setGoals({ targetGpa: g.target });
    // the goals are gone once one is taken: stay with the new answer
    answer.current?.focus({ preventScroll: true });
  };
  const sky = useMemo(() => {
    const [day, night] = [skyAt(there ? 1050 : 720, look), skyAt(1300, look)] as Record<string, string>[];
    return { "--day-1": day["--sky-1"], "--day-2": day["--sky-2"], "--night-1": night["--sky-1"], "--night-2": night["--sky-2"] } as CSSProperties;
  }, [look, there]);

  return (
    <section aria-labelledby={id} data-reach={verdict.kind} className={cn("@container rounded-dialog shadow-card", css.reach, className)} style={sky}>
      <div className="grid @2xl:grid-cols-[18.5rem_1fr] @2xl:items-center">
        {/* on a phone the action stands beside the number, so the picture is in the first screen */}
        <div className="grid grid-cols-[1fr_auto] items-end gap-x-3 px-5 pt-5 @2xl:grid-cols-1 @2xl:py-7 @2xl:ps-7 @2xl:pe-0">
          <div>
            <h2 id={id} className="text-small font-semibold">{label}</h2>
            <p className="nums w-fit text-figure font-extrabold" dir="ltr">
              {from.gpa > 0 ? tried ? from.gpa.toFixed(2) : <CountUp value={from.gpa} decimals={2} /> : "—"}
            </p>
          </div>
          {children && <div className="@2xl:order-last @2xl:mt-4">{children}</div>}
          <div className="col-span-full">
          <div role="status">
            <p ref={answer} tabIndex={-1} className="mt-3 text-subheading font-bold text-balance outline-none">{say.answer}</p>
            {say.how && <p className="text-small text-white/90">{say.how}</p>}
            {say.aside && <p className="text-small text-white/90">{say.aside}</p>}
          </div>
          {verdict.kind === "far" && verdict.goals.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {verdict.goals.map((g) => (
                <Button key={g.target} variant="pictureQuiet" onClick={() => pick(g)} aria-label={`خلّ هدفك ${g.target.toFixed(2)}، يحتاج متوسط ${g.need.toFixed(2)}`} className="px-2.5">
                  <b className="nums">{g.target.toFixed(2)}</b>
                  <span className="text-small font-normal">بمتوسط <span className="nums">{g.need.toFixed(2)}</span></span>
                </Button>
              ))}
            </div>
          )}
          {standing.plan === null && <PlanHoursForm onPicture className="mt-3" />}
          {!(target > 0) && verdict.kind !== "done" && (
            <TargetDialog standing={standing} target={target} trigger={<Button variant="picture" className="mt-3">حدّد هدفك</Button>} />
          )}
          </div>
        </div>
        <Picture standing={standing} terms={terms} target={target} tried={tried} there={there} dim={verdict.kind === "far"} />
      </div>
      <div className={css.ground} aria-hidden />
      <div className="sadu absolute inset-x-0 bottom-0" aria-hidden />
    </section>
  );
}

function Picture({ standing, terms, target, tried, there, dim }: { standing: Standing; terms: readonly TermPoint[]; target: number; tried?: Standing; there: boolean; dim: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const walked = useRef<SVGLineElement>(null);
  const shade = useId();
  const [size, setSize] = useState({ width: 358, height: 248 });
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const after = tried ?? standing;
  const d = useMemo(() => drawReach({ standing, terms, target, tried, ...size }), [standing, terms, target, tried, size]);
  const onMove = useCallback((x: number) => walked.current?.setAttribute("x2", String(x)), []);
  const { road } = d;

  return (
    <div className="self-end">
      <div ref={box} className={css.picture}>
        <svg aria-hidden>
          <defs>
            <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--glow)" stopOpacity="0.5" />
              <stop offset="1" stopColor="var(--glow)" stopOpacity="0.12" />
            </linearGradient>
          </defs>
          {d.ticks.map((t) => (
            <g key={t.value}>
              <line x1={FRAME.left} x2={size.width - FRAME.right} y1={t.y} y2={t.y} stroke="#fff" strokeOpacity="0.14" />
              <text x={size.width - FRAME.right + 9} y={t.y + 4} fill="#fff" fillOpacity="0.85" className="nums text-caption" direction="ltr">{t.value.toFixed(2)}</text>
            </g>
          ))}
          {/* the road: passed, this term, the rest */}
          <line x1={road.from} x2={road.to} y1={road.y} y2={road.y} stroke="#fff" strokeOpacity="0.28" strokeWidth="6" strokeLinecap="round" />
          <line x1={after.done} x2={road.term} y1={road.y} y2={road.y} stroke="#fff" strokeOpacity="0.4" strokeWidth="6" strokeLinecap="round" />
          <line ref={walked} x1={road.from} x2={after.done} y1={road.y} y2={road.y} stroke="#fff" strokeWidth="6" strokeLinecap="round" />
          {terms.slice(0, -1).map((t) => (
            <circle key={t.semester} cx={d.x(t.done)} cy={road.y} r="2" fill="var(--deep)" />
          ))}
          {standing.plan !== null && (
            <g transform={`translate(${FRAME.left - 6} ${road.y})`}>
              <path d="M0 2V-34" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M-1.5-33C-8-37-13-29-21-32V-18C-13-15-8-23-1.5-19Z" fill="var(--glow)" />
            </g>
          )}
          <g className={css.open} key={`${standing.done}`}>
            {d.area && <path d={d.area} fill={`url(#${shade})`} />}
            {d.ceiling && <path d={d.ceiling} fill="none" stroke="var(--glow)" strokeWidth="2" strokeLinecap="round" />}
            {d.way && <path d={d.way} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.1 7.5" />}
          </g>
          {d.dots.map((p, i) => (
            <g key={terms[i].semester}>
              <line x1={p.x} x2={p.x} y1={p.line} y2={p.y} stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />
              <circle cx={p.x} cy={p.y} r="3.5" fill="var(--top)" stroke="#fff" strokeWidth="1.75" />
            </g>
          ))}
          {d.past && <path d={d.past} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
          {d.tried && <path d={d.tried.path} fill="none" stroke="var(--glow)" strokeWidth="4" strokeLinecap="round" />}
          {d.now && <circle cx={d.now.x} cy={d.now.y} r={d.tried ? 5 : 7.5} fill="#fff" />}
          {d.tried && <circle cx={d.tried.x} cy={d.tried.y} r="7.5" fill="var(--glow)" stroke="#fff" strokeWidth="2.5" />}
          {d.best && (
            <text x={FRAME.left} y={d.best.y} fill="#fff" className="text-caption font-semibold" direction="rtl" textAnchor="end">
              أعلى شي {d.best.value.toFixed(2)}
            </text>
          )}
        </svg>
        <Fox hours={standing.done} x={d.x} ground={road.y} proud={there} onMove={onMove} />
        {d.pill && (
          <TargetDialog
            standing={standing}
            target={target}
            trigger={
              <Button variant="bare" aria-label={`المستهدف ${target.toFixed(2)}، غيّره`} className="absolute left-1.5 flex h-11 w-14 cursor-pointer items-center justify-center rounded-control" style={{ top: d.pill.y - 22 }}>
                <span className={cn("nums rounded-full border-2 px-2 py-0.5 text-small leading-5 font-bold", dim ? "border-white/80 border-dashed text-white" : "border-white bg-white text-[#17152b]")}>{target.toFixed(2)}</span>
              </Button>
            }
          />
        )}
      </div>
      <HoursDialog
        standing={standing}
        trigger={
          <Button variant="bare" className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-5 text-start text-small text-white hover:underline">
            <span>{tried ? "بعد الفصل" : "خلّصت"} <b className="nums">{after.done}</b>{standing.plan !== null && <> من <b className="nums">{standing.plan}</b></>} ساعة</span>
            {after.left !== null && after.left > 0 && <span className="text-white/85">باقي <b className="nums">{after.left}</b></span>}
          </Button>
        }
      />
    </div>
  );
}
