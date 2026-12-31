"use client";

/**
 * The app's own screens, small, on the landing road: not pictures of them.
 * Each one works, with a sample student's data (the one of
 * scripts/capture-landing.mjs) and the rules the app itself uses: the grade
 * scale, the absence limits, the building's plan and its routes, the text of
 * the article, the lesson's step player.
 */
import { useState, type ReactNode } from "react";
import { Check, FileText, MapPin, Minus, Plus, RotateCcw } from "lucide-react";
import { Button, IconButton, buttonClass } from "@/components/ds/button";
import { Pill } from "@/components/ds/surface";
import { StepsSim } from "@/components/tutor/steps-sim";
import { formatMinutes } from "@/lib/agenda";
import { absenceStatus } from "@/lib/attendance";
import { ARTICLE, WAYS } from "@/lib/landing-demo";
import { GRADE_POINTS, SELECTABLE_GRADES } from "@/lib/grade-scale";
import { cn } from "@/lib/utils";
import { feel } from "@/store/fennecStore";

function Screen({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="w-full rounded-dialog border border-line bg-surface text-ink shadow-dialog">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <p className="font-bold">{title}</p>
        <p className="text-caption text-ink-muted">{note ?? "بيانات تجريبية"}</p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

// ── «اليوم» ─────────────────────────────────────────────────────────────

/** Two lectures a week for the fifteen weeks of a term. */
const LECTURES = 30;
const TERM = ["2026-09-06", "2026-10-11"];

export function TodayScreen() {
  const [absent, setAbsent] = useState(false);
  const [done, setDone] = useState(false);
  const s = absenceStatus([...TERM, ...(absent ? ["2026-11-15"] : [])].map((date) => ({ id: date, date, excused: false })), LECTURES);
  return (
    <Screen title="اليوم">
      <div className="rounded-card bg-linear-to-b from-brand-hover to-brand p-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-small font-semibold text-white/90">التالي: محاضرة</p>
            <p className="text-heading font-bold">الذكاء الاصطناعي</p>
            <p className="text-small text-white/90">حتى 9:40، قاعة 1</p>
          </div>
          <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-small font-semibold">بعد 30 دقيقة</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href="#hour-map" className={buttonClass({ variant: "picture" })}>
            <MapPin aria-hidden /> وين القاعة؟
          </a>
          <Button
            variant={absent ? "picture" : "pictureQuiet"}
            aria-pressed={absent}
            data-fennec="road-today"
            onClick={() => {
              setAbsent(!absent);
              feel(absent ? "happy" : "worried", { ms: 1800 });
            }}
          >
            غبت
          </Button>
        </div>
      </div>
      <div className="mt-4" role="status">
        <div className="flex items-center justify-between gap-3">
          <p className="text-small font-semibold">غيابك في المادة</p>
          <Pill tone={s.level === "safe" ? "success" : s.level === "warning" ? "warning" : "danger"}>
            {s.remaining === 0 ? "وصلت الحد" : s.remaining === 1 ? "باقي لك مرة وحدة" : s.remaining === 2 ? "باقي لك مرتين" : `باقي لك ${s.remaining}`}
          </Pill>
        </div>
        <div className="mt-2 flex gap-1.5" aria-hidden>
          {Array.from({ length: s.maxUnexcused }, (_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full motion-safe:transition-colors", i < s.unexcused ? (s.level === "safe" ? "bg-brand" : "bg-warning-line") : "bg-surface-sunken")} />
          ))}
        </div>
      </div>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        <li className="flex min-h-12 items-center gap-3 text-small">
          <span className="nums w-11 text-ink-muted" dir="ltr">10:00</span>
          <span className="flex-1 font-semibold">شبكات الحاسب</span>
          <span className="text-ink-muted">قاعة 2</span>
        </li>
        <li className="flex min-h-12 items-center gap-3 text-small">
          <span className="nums w-11 text-ink-muted" dir="ltr">4:00</span>
          <span className={cn("flex-1 font-semibold", done && "text-ink-muted line-through")}>راجع البحث في الرسوم، 50 دقيقة</span>
          <Button
            size="sm"
            aria-pressed={done}
            onClick={() => {
              setDone(!done);
              if (!done) feel("proud", { ms: 1800 });
            }}
          >
            <Check aria-hidden /> تم
          </Button>
        </li>
      </ul>
    </Screen>
  );
}

// ── «الخريطة» ───────────────────────────────────────────────────────────

export function MapScreen() {
  const [at, setAt] = useState(0);
  const way = WAYS[at];
  const [x, y] = way.d.split(" ").at(-1)!.split(",").map(Number);
  return (
    <Screen title="الخريطة" note="الدور الأرضي">
      <div className="flex flex-wrap gap-2" role="group" aria-label="وين تبي تروح؟" data-fennec="road-map">
        {WAYS.map((w, i) => (
          <Button key={w.to} size="sm" variant={i === at ? "primary" : "secondary"} aria-pressed={i === at} onClick={() => setAt(i)}>
            {w.to}
          </Button>
        ))}
      </div>
      <div className="relative mt-3 overflow-hidden rounded-card border border-line bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer */}
        <img src="/landing/road/plan.webp" alt={`مخطط الدور الأرضي والمسار من المدخل الرئيسي إلى ${way.to}`} width={900} height={638} loading="lazy" className="floor-plan block w-full" />
        <div aria-hidden className="floor-tint absolute inset-0" />
        <svg viewBox="52 27 48 34" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          <polyline key={at} points={way.d} pathLength={1} fill="none" stroke="var(--ds-brand)" strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round" className="road-way" />
          <circle cx={94.7} cy={50.1} r={0.9} fill="var(--ds-accent)" />
          <circle cx={x} cy={y} r={1.1} fill="var(--ds-brand)" stroke="#fff" strokeWidth={0.4} />
        </svg>
      </div>
      <p className="mt-3 text-small" role="status">
        من المدخل الرئيسي إلى {way.to}: <span className="nums font-bold">{way.metres}</span> متر، أقل من دقيقة.
      </p>
    </Screen>
  );
}

// ── الدرس ───────────────────────────────────────────────────────────────

const STACK = {
  kind: "steps" as const,
  caption: "المكدس",
  layout: "stack" as const,
  steps: [
    { caption: "نضيف 5 بأمر push(5)", items: ["5"] },
    { caption: "نضيف 8 فوقها بأمر push(8)", items: ["5", "8"] },
    { caption: "نضيف 3 فوقهم بأمر push(3)", items: ["5", "8", "3"] },
    { caption: "نسحب بأمر pop() وتطلع 3، آخر وحدة دخلت", items: ["5", "8"] },
  ],
};

export function LessonScreen() {
  return (
    <Screen title="المكدس" note="من ملفك، صفحة 12">
      <p className="mb-3 text-small text-ink-muted">المكدس مثل صحون فوق بعض: آخر صحن تحطه هو أول صحن تشيله.</p>
      <div className="rounded-card border border-line bg-surface-sunken p-3 [&_.min-h-24]:min-h-44" data-fennec="road-lesson">
        <StepsSim visual={STACK} />
      </div>
    </Screen>
  );
}

// ── «اسأل فطن» ──────────────────────────────────────────────────────────

const ASKED = [
  { q: "كم مرة أقدر أغيب قبل الحرمان؟", a: "بدون عذر: إلى 15% من محاضرات المادة. إذا زاد غيابك عنها تنحرم من الاختبار النهائي." },
  { q: "ولو عندي عذر؟", a: "مع عذر مقبول يوصل الحد إلى 25% من محاضرات المادة." },
  { q: "وش يصير لو انحرمت؟", a: "تُعد راسبًا في المقرر، ويُرصد لك التقدير محروم (ح)." },
];
export function ChatScreen() {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <Screen title="اسأل فطن">
      <div className="flex flex-col gap-3" aria-live="polite">
        <p className="ms-auto w-fit max-w-[85%] rounded-card rounded-tl-sm bg-brand px-4 py-2.5 text-body text-on-brand">{ASKED[at].q}</p>
        <p className="w-fit max-w-[90%] rounded-card rounded-tr-sm border border-line bg-surface-raised px-4 py-2.5 text-body">{ASKED[at].a}</p>
      </div>
      <Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)} data-fennec="road-chat" className="mt-3 max-w-full border-info-line bg-info-soft text-info-ink hover:border-info-ink hover:bg-info-soft">
        <FileText aria-hidden /> المادة 14
        <span className="min-w-0 truncate font-normal text-ink">لائحة الدراسة والاختبارات</span>
      </Button>
      {open && <p className="mt-2 max-h-36 overflow-y-auto rounded-card border border-line bg-surface-sunken p-3 text-small" tabIndex={0} role="region" aria-label="نص المادة 14">{ARTICLE}</p>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3" role="group" aria-label="اسأل">
        {ASKED.map(({ q }, i) =>
          i === at ? null : (
            <Button key={q} size="sm" className="max-w-full whitespace-normal" onClick={() => setAt(i)}>
              {q}
            </Button>
          ),
        )}
      </div>
    </Screen>
  );
}

// ── «وقتي» ──────────────────────────────────────────────────────────────

const DAYS = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const LONG = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
/** Lectures by day, in minutes after midnight. */
const IN_CLASS = [[[480, 580], [600, 700]], [[540, 640], [780, 880]], [[600, 700], [780, 880]], [[480, 580], [600, 700]], [[540, 640]], [], []];
const SESSIONS = [
  { id: "ai", name: "الذكاء الاصطناعي", min: 50, day: 0, at: 960 },
  { id: "db", name: "قواعد البيانات", min: 45, day: 1, at: 1020 },
  { id: "net", name: "شبكات الحاسب", min: 50, day: 2, at: 1020 },
  { id: "sec", name: "أمن المعلومات", min: 60, day: 3, at: 960 },
  { id: "db2", name: "قواعد البيانات", min: 50, day: 4, at: 990 },
  { id: "ai2", name: "الذكاء الاصطناعي", min: 60, day: 6, at: 660 },
];
/** The strip of «وقتي»: seven days side by side on one clock, 8 to 6. */
const HOURS = [480, 720, 960];
const down = (m: number) => `${((m - 480) / 600) * 100}%`;

export function WeekScreen() {
  const [missed, setMissed] = useState(false);
  const [day, setDay] = useState(1);
  // Monday's session goes to the lightest day still ahead that is not the day off, in its free time
  const plan = SESSIONS.map((s) => (missed && s.id === "db" ? { ...s, day: 4, at: 720 } : s));
  const here = plan.filter((s) => s.day === day).sort((a, b) => a.at - b.at);
  return (
    <Screen title="وقتي">
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="أيام الأسبوع">
        {DAYS.map((d, i) => {
          const mine = plan.filter((s) => s.day === i);
          return (
            <Button key={d} variant="bare" aria-pressed={i === day} onClick={() => setDay(i)} className={cn("flex min-w-0 flex-col gap-1.5 rounded-control px-0.5 py-1.5 transition-colors", i === day ? "bg-info-soft" : "hover:bg-surface-sunken")}>
              <span className="sr-only">{`${LONG[i]}: ${mine.length ? mine.map((s) => `${s.name} ${s.min} دقيقة`).join("، ") : i === 5 ? "راحتك" : "بدون مذاكرة"}`}</span>
              <span aria-hidden className={cn("text-center text-caption", i === day ? "font-bold text-info-ink" : "text-ink-muted")}>{d}</span>
              <span aria-hidden className="relative block h-32">
                {HOURS.map((m) => <span key={m} className="absolute inset-x-0 border-t border-line" style={{ top: down(m) }} />)}
                {IN_CLASS[i].map(([from, to]) => <span key={from} className="absolute inset-x-0.5 rounded-sm bg-ink-muted/45" style={{ top: down(from), height: `calc(${down(480 + to - from)} - 1px)` }} />)}
                {mine.map((s) => <span key={s.id} className="road-session absolute inset-x-0.5 rounded-sm border-2 border-info-ink bg-info-soft" style={{ top: down(s.at), height: down(480 + s.min) }} />)}
              </span>
            </Button>
          );
        })}
      </div>
      <p className="mt-2 flex gap-4 text-caption text-ink-muted" aria-hidden>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm bg-ink-muted/45" /> محاضرة</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-sm border-2 border-info-ink bg-info-soft" /> مذاكرة</span>
      </p>
      <div className="mt-3 min-h-14 border-t border-line pt-3 text-small" role="status">
        <p className="font-semibold">{LONG[day]}</p>
        <p className="text-ink-muted">{here.length ? here.map((s) => `${s.name} ${formatMinutes(s.at)}، ${s.min} دقيقة`).join(". ") : day === 5 ? "يوم راحتك، ما ينحط فيه شي." : missed && day === 1 ? "فاتك، وانتقلت جلسته إلى الخميس." : "ما فيه مذاكرة."}</p>
      </div>
      <Button
        className="mt-3 w-full"
        variant={missed ? "secondary" : "primary"}
        data-fennec="road-week"
        onClick={() => {
          setMissed(!missed);
          setDay(missed ? 1 : 4);
          feel(missed ? "listen" : "happy", { ms: 1800 });
        }}
      >
        {missed ? <><RotateCcw aria-hidden /> رجّع الأسبوع</> : "فاتني يوم الإثنين"}
      </Button>
    </Screen>
  );
}

// ── «معدّلي» ────────────────────────────────────────────────────────────

/** Forty-one hours done with 149 points: 3.63. */
const SO_FAR = { hours: 41, points: 149 };
const TARGET = 3.7;
const NOW = [
  { name: "الذكاء الاصطناعي", hours: 3, grade: 1 },
  { name: "قواعد البيانات", hours: 3, grade: 2 },
  { name: "شبكات الحاسب", hours: 3, grade: 1 },
];

export function RecordScreen() {
  const [grades, setGrades] = useState(NOW.map((c) => c.grade));
  const gpaOf = (g: number[]) => (SO_FAR.points + NOW.reduce((n, c, i) => n + c.hours * GRADE_POINTS[SELECTABLE_GRADES[g[i]]]!, 0)) / (SO_FAR.hours + NOW.reduce((n, c) => n + c.hours, 0));
  const before = SO_FAR.points / SO_FAR.hours;
  const gpa = gpaOf(grades);
  const there = gpa >= TARGET - 1e-9;
  const set = (i: number, by: number) => {
    const next = grades.map((g, k) => (k === i ? Math.max(0, Math.min(SELECTABLE_GRADES.length - 1, g + by)) : g));
    setGrades(next);
    if (gpaOf(next) >= TARGET - 1e-9 && !there) feel("proud", { ms: 2200 });
  };
  return (
    <Screen title="معدّلي">
      <div className="flex items-end justify-between gap-3" role="status">
        <div>
          <p className="text-small text-ink-muted">معدلك لو جبت هالدرجات</p>
          <p className="nums text-figure font-extrabold text-info-ink" dir="ltr">{gpa.toFixed(2)}</p>
        </div>
        <Pill tone={there ? "success" : gpa >= before ? "info" : "warning"}>{there ? "وصلت هدفك" : `هدفك ${TARGET.toFixed(2)}`}</Pill>
      </div>
      <div className="relative mt-3 h-2 rounded-full bg-surface-sunken" aria-hidden>
        {/* from 3.40 to 3.80: where this student can get to in one term */}
        <span className="absolute inset-y-0 start-0 rounded-full bg-brand motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${Math.max(3, Math.min(100, ((gpa - 3.4) / 0.4) * 100))}%` }} />
        <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ insetInlineStart: `${((TARGET - 3.4) / 0.4) * 100}%` }} />
      </div>
      <ul className="mt-4 divide-y divide-line border-t border-line" data-fennec="road-record">
        {NOW.map((c, i) => (
          <li key={c.name} className="flex min-h-14 items-center gap-2">
            <span className="flex-1 text-small font-semibold">{c.name}</span>
            <IconButton label={`ارفع تقدير ${c.name}`} onClick={() => set(i, -1)} disabled={grades[i] === 0}>
              <Plus aria-hidden />
            </IconButton>
            <span className="nums w-8 text-center font-bold" dir="ltr">{SELECTABLE_GRADES[grades[i]]}</span>
            <IconButton label={`نزّل تقدير ${c.name}`} onClick={() => set(i, 1)} disabled={grades[i] === SELECTABLE_GRADES.length - 1}>
              <Minus aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
