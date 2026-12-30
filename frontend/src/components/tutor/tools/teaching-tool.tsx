"use client";

import { useState } from "react";
import { BarChart3, Check, Code2, FileText, GitCompare, Layers, Lightbulb, PencilLine, Sparkles, Terminal, Workflow, type LucideIcon } from "lucide-react";
import { BotMarkdown } from "@/components/bot-markdown";
import { Button } from "@/components/ds/button";
import { Diagram } from "@/components/tutor/diagram";
import { StepsSim } from "@/components/tutor/steps-sim";
import { PlayerControls, readingTime, usePlayer } from "@/components/tutor/tools/player";
import { cn } from "@/lib/utils";
import type { TeachingTool as Tool } from "@/lib/tutor";

const KIND: Record<Tool["kind"], { label: string; Icon: LucideIcon }> = {
  diagram: { label: "تتبّع التدفق", Icon: Workflow },
  steps: { label: "محاكاة", Icon: Layers },
  terminal: { label: "جرّب الأوامر", Icon: Terminal },
  code: { label: "الكود سطر بسطر", Icon: Code2 },
  table: { label: "مقارنة", Icon: GitCompare },
  chart: { label: "بالأرقام", Icon: BarChart3 },
  try: { label: "جرّب بنفسك", Icon: PencilLine },
};

/** One tool inside the lesson, framed the same way whatever it is. */
export function TeachingTool({ tool, onSlide }: { tool: Tool; onSlide: (p: number) => void }) {
  const { label, Icon } = KIND[tool.kind];
  return (
    <section aria-label={`${label}: ${tool.title}`} className={cn("overflow-hidden rounded-card border", tool.kind === "try" ? "border-info-line" : "border-line")}>
      <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5", tool.kind === "try" ? "border-info-line bg-info-soft" : "border-line bg-surface-sunken")}>
        <span className="inline-flex items-center gap-1.5 text-caption font-bold text-info-ink">
          <Icon className="size-4" aria-hidden /> {label}
        </span>
        <h4 className="min-w-0 flex-1 basis-48 text-small font-bold" dir="auto">{tool.title}</h4>
        <span className="inline-flex items-center gap-1 text-caption text-ink-muted">
          {tool.origin === "lecture" ? <FileText className="size-3" aria-hidden /> : <Sparkles className="size-3" aria-hidden />}
          {tool.origin === "lecture" ? "من محاضرتك" : "إضافة توضيحية"}
        </span>
      </header>
      <div className="bg-canvas p-4">
        <Body tool={tool} onSlide={onSlide} />
      </div>
    </section>
  );
}

function Body({ tool, onSlide }: { tool: Tool; onSlide: (p: number) => void }) {
  switch (tool.kind) {
    case "diagram":
      return <Diagram diagram={tool.diagram} caption={tool.title} story={tool.story} />;
    case "steps":
      return <StepsSim visual={{ kind: "steps", caption: tool.title, layout: tool.layout, steps: tool.steps }} />;
    case "terminal":
      return <TerminalRuns runs={tool.runs} />;
    case "code":
      return <CodeWalk code={tool.code} notes={tool.notes} />;
    case "table":
      return <CompareTable columns={tool.columns} rows={tool.rows} caption={tool.title} />;
    case "chart":
      return <Bars bars={tool.bars} unit={tool.unit} />;
    case "try":
      return <TryIt question={tool.question} hint={tool.hint} solution={tool.solution} onSlide={onSlide} />;
  }
}

/** Commands run one at a time; what ran before stays above, as in a real terminal. */
function TerminalRuns({ runs }: { runs: { command: string; output: string; note: string }[] }) {
  const p = usePlayer(runs.length, (k) => readingTime(runs[k]?.note, 2400));
  return (
    <div className="space-y-3">
      <div dir="ltr" className="max-h-96 overflow-auto rounded-control border border-line bg-surface-sunken p-3 text-left font-mono text-small leading-6" role="log" aria-label="الطرفية">
        {runs.slice(0, p.at + 1).map((r, i) => (
          <div key={i} className={cn("whitespace-pre-wrap break-words", i < p.at && "text-ink-muted")}>
            <span className="font-bold text-success-ink" aria-hidden>$ </span>
            <span className={cn(i === p.at && "font-bold")}>{r.command}</span>
            {r.output && <div>{r.output}</div>}
          </div>
        ))}
      </div>
      <Said step={p.at} total={runs.length} text={runs[p.at].note} />
      <PlayerControls player={p} play="شغّل الكل" next="الأمر التالي" />
    </div>
  );
}

function Said({ step, total, text }: { step: number; total: number; text: string }) {
  return (
    <p className="min-h-12 text-small leading-6" aria-live="polite">
      <span className="nums font-bold text-info-ink">{step + 1} من {total} · </span>
      {/* Arabic prose even when it opens with an English word: «push يضيف» */}
      <bdi dir="rtl">{text}</bdi>
    </p>
  );
}

/** A program with the lines being explained lit up. */
function CodeWalk({ code, notes }: { code: string; notes: { from: number; to: number; text: string }[] }) {
  const p = usePlayer(notes.length, (k) => readingTime(notes[k]?.text, 2600));
  const now = notes[p.at];
  return (
    <div className="space-y-3">
      <pre dir="ltr" tabIndex={0} className="overflow-x-auto rounded-control border border-line bg-surface-sunken py-2 text-left font-mono text-small leading-6 focus-ring">
        {code.split("\n").map((line, i) => {
          const on = i + 1 >= now.from && i + 1 <= now.to;
          return (
            <code key={i} className={cn("flex min-w-max gap-3 border-s-2 px-3", on ? "border-info-ink bg-info-soft" : "border-transparent text-ink-muted")}>
              <span className="w-6 shrink-0 select-none text-end opacity-60" aria-hidden>{i + 1}</span>
              <span className="whitespace-pre">{line || " "}</span>
            </code>
          );
        })}
      </pre>
      <Said step={p.at} total={notes.length} text={`${now.from === now.to ? `السطر ${now.from}` : `الأسطر ${now.from}–${now.to}`}: ${now.text}`} />
      <PlayerControls player={p} play="اشرح الكل" />
    </div>
  );
}

function CompareTable({ columns, rows, caption }: { columns: string[]; rows: { cells: string[] }[]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-control border border-line" role="region" aria-label={caption} tabIndex={0}>
      <table className={cn("w-full border-collapse text-small", columns.length > 3 && "min-w-md")}>
        <thead className="bg-surface-sunken">
          <tr>
            {columns.map((c, i) => (
              <th key={i} scope="col" className={cn("px-3 py-2.5 text-start font-bold", i > 0 && "text-info-ink")} dir="auto">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.cells.map((c, k) =>
                k === 0 ? (
                  <th key={k} scope="row" className="px-3 py-2.5 text-start align-top font-bold" dir="auto">{c}</th>
                ) : (
                  <td key={k} className="px-3 py-2.5 text-start align-top leading-6" dir="auto">{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function Bars({ bars, unit }: { bars: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(...bars.map((b) => b.value));
  return (
    <dl className="space-y-3">
      {bars.map((b) => (
        <div key={b.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-small">
            <dt dir="auto">{b.label}</dt>
            <dd className="nums font-bold" dir="ltr">{NUMBER.format(b.value)}{unit && <span className="ms-1 font-normal text-ink-muted">{unit}</span>}</dd>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
            <div className="h-full min-w-1 rounded-full bg-brand" style={{ width: `${(b.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}

/** A problem first, its solution only when the student asks for it. */
function TryIt({ question, hint, solution, onSlide }: { question: string; hint: string; solution: string; onSlide: (p: number) => void }) {
  const [shown, setShown] = useState<"question" | "hint" | "solution">("question");
  return (
    <div className="space-y-3">
      <BotMarkdown content={question} onSlide={onSlide} />
      {hint && shown === "hint" && (
        <p className="flex gap-2 rounded-control border border-warning-line bg-warning-soft px-3 py-2 text-small leading-6" role="status">
          <Lightbulb className="mt-1 size-4 shrink-0 text-warning-ink" aria-hidden /> <span dir="rtl">{hint}</span>
        </p>
      )}
      {shown === "solution" ? (
        <div className="rounded-control border border-success-line bg-success-soft px-3.5 py-3" role="status">
          <p className="mb-1 flex items-center gap-1.5 text-small font-bold text-success-ink">
            <Check className="size-4" aria-hidden /> الحل خطوة بخطوة
          </p>
          <BotMarkdown content={solution} onSlide={onSlide} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {hint && shown === "question" && <Button size="sm" onClick={() => setShown("hint")}>عطني بداية</Button>}
          <Button size="sm" onClick={() => setShown("solution")}>شوف الحل</Button>
          <span className="text-caption text-ink-muted">حلّه بنفسك أول، وبعدها قارن.</span>
        </div>
      )}
    </div>
  );
}
