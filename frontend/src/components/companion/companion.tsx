"use client";

/**
 * فطن on the page: ties his mind (lib/companion.ts) to his body (walker.ts).
 *
 *   he lives in the page's painting, or at the bottom of the window;
 *   he brings one hint at a time, goes to the thing it is about and points;
 *   pressed, he says how the day stands and offers three things;
 *   picked up, he hangs from the hand; put down, he stays; thrown off the
 *   page, he is gone for the day, and only a «must» brings him back.
 *
 * His words are ordinary text in a status region with ordinary buttons, so
 * they are read out and reached with the keyboard; the body is a picture.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Send, X } from "lucide-react";
import { Walker } from "@/components/companion/walker";
import { remainingFor, situation } from "@/components/companion/situation";
import { Button, IconButton } from "@/components/ds/button";
import { LogoMark } from "@/components/logo";
import { FACE_OF } from "@/components/fennec/actor";
import { askChat } from "@/lib/ask-chat";
import { SHOWN, brief, guide, pick, thoughts, unasked, type Hint, type Weight } from "@/lib/companion";
import { dayKey } from "@/lib/day";
import { wayFor } from "@/lib/find-way";
import { normalizePath } from "@/lib/routes";
import { count } from "@/lib/format-date";
import { useLook } from "@/lib/look";
import { useToastStore } from "@/lib/toast";
import { useBackendStatus } from "@/lib/backend-status";
import { cn } from "@/lib/utils";
import { useAttendanceStore } from "@/store/attendanceStore";
import { useCompanion } from "@/store/companionStore";
import { useFennec } from "@/store/fennecStore";
import css from "./companion.module.css";

/** Seconds on a page before he brings anything up, and how long it stays before it folds away. */
const SETTLE = 3.5;
const FOLD = 9;
/** He brings nothing up while the student is at something: this long after their last press. */
const QUIET_MS = 5000;
/** Kept clear at the foot of the window for his words, on a phone over the tabs. */
const FOOT = 170;
/** When he last spoke unasked in this visit. After that only a «must» comes, and not on the heels of the first. */
let spoke: number | null = null;
const APART = 20 * 60_000;

/** `docked`: he brought it up himself, so it lies at the foot of the page and covers nothing. */
type Speech = { kind: "hint"; hint: Hint; docked?: boolean } | { kind: "guide"; step: number; of: number; text: string } | { kind: "menu"; text: string } | { kind: "words"; text: string };

const find = (name?: string) => (name ? ([...document.querySelectorAll(`[data-fennec="${name}"]`)].find((el) => el.getClientRects().length > 0) ?? null) : null);
const busyElsewhere = () => Boolean(document.querySelector("[role=dialog],[role=alertdialog],[role=menu],[role=listbox]")) || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName ?? "");

export default function Companion({ ready }: { ready: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const walker = useRef<Walker | null>(null);
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [away, setAway] = useState(false);
  const speaking = useRef<Speech | null>(null);
  /** When the student last pressed anything. */
  const pressed = useRef(-QUIET_MS);
  /** On his way to say something. */
  const going = useRef(false);
  const arrived = useRef(0);
  /** What he said and nobody answered: a dot on his ears, and there when they are pressed. */
  const [kept, setKept] = useState<Hint | null>(null);
  const held = useRef(false);
  const [ask, setAsk] = useState("");
  const look = useLook((s) => s.look);
  const { mode, awayDay, heard, sendAway } = useCompanion();
  const busy = useCompanion((s) => s.busy > 0);
  const working = useCompanion((s) => s.working);

  const today = () => dayKey(new Date());
  const gone = awayDay !== null && awayDay === dayKey(new Date());
  const only = useCallback((): Weight[] => {
    const s = useCompanion.getState();
    return s.mode === "musts" || s.awayDay === today() ? ["must"] : ["must", "useful", "tip"];
  }, []);

  const say = useCallback((next: Speech | null) => {
    speaking.current = next;
    setSpeech(next);
    const said = next && (next.kind === "hint" ? next.hint.text : next.text);
    if (walker.current) walker.current.actor.talk = said ? Math.min(3, 0.4 + said.length * 0.045) : 0;
  }, []);

  const hush = useCallback(
    (leave = false) => {
      const w = walker.current;
      say(null);
      w?.relax();
      const { visiting } = useCompanion.getState();
      if (leave || visiting || only().length === 1) {
        w?.leave(() => {
          useCompanion.setState({ visiting: false });
          setAway(!visiting);
        });
      }
    },
    [say, only],
  );

  /** Go to what the hint is about, and say it there. */
  const present = useCallback(
    (hint: Hint) => {
      const w = walker.current;
      if (!w) return;
      heard(hint.id);
      going.current = true;
      setAway(false);
      if (useCompanion.getState().busy) useCompanion.setState({ visiting: true });
      const tell = () => {
        going.current = false;
        w.actor.face = hint.face;
        // pointing at a thing, his words are at the foot of the page and never on it
        say({ kind: "hint", hint, docked: Boolean(hint.at) });
      };
      const start = () => {
        const el = find(hint.at);
        if (!el) {
          return w.settle(() => {
            w.feel(hint.face, 5);
            tell();
          });
        }
        const r = el.getBoundingClientRect();
        const hidden = r.top < 90 || r.bottom > window.innerHeight - FOOT;
        if (hidden) el.scrollIntoView({ block: "center", behavior: w.motion ? "smooth" : "auto" });
        setTimeout(() => w.show(el, tell), hidden ? 480 : 0);
      };
      if (w.here) start();
      else w.enter(start, true);
    },
    [heard, say],
  );

  // his body: made once
  useEffect(() => {
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    useLook.getState().sync();
    const w = new Walker(
      canvas.current!,
      hit.current!,
      ring.current!,
      bubble.current!,
      {
        onGone: () => {
          say(null);
          going.current = false;
          sendAway(today());
          useCompanion.setState({ visiting: false });
          setAway(true);
        },
        onLand: (hard) => {
          if (hard) say({ kind: "words", text: "آي! طيب طيب…" });
        },
      },
      window.innerWidth < 640 ? 84 : 110,
      motion,
    );
    w.homeOnly = true;
    walker.current = w;
    return () => {
      w.stop();
      walker.current = null;
    };
  }, [say, sendAway]);

  useEffect(() => {
    // the look's colours are on <html> by the next frame
    const id = requestAnimationFrame(() => walker.current?.recolour());
    return () => cancelAnimationFrame(id);
  }, [look]);

  // on a page: come in, unless a scene of its own has him or he was sent away
  useEffect(() => {
    const w = walker.current;
    if (!w) return;
    arrived.current = performance.now();
    going.current = false;
    useCompanion.setState({ visiting: false });
    say(null);
    setKept(null);
    w.relax();
    if (busy || gone || mode !== "on") {
      if (w.here) w.vanish();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab that calls him back follows where he is
      setAway(!busy);
      return;
    }
    // he comes where the page has a place for him; elsewhere his ears wait at the edge
    const t = setTimeout(() => (w.welcome ? w.enter() : setAway(true)), w.here ? 0 : 700);
    return () => clearTimeout(t);
  }, [pathname, busy, gone, mode, say]);

  // an answer is ready (chat/work-card.tsx) and there is somewhere to go next: he comes back and shows it
  useEffect(() => {
    if (!working) return;
    return () => {
      let tries = 0;
      const t = setInterval(() => {
        const w = walker.current;
        const next = find("chat-next");
        if (++tries > 16 || useCompanion.getState().working || (tries > 3 && !next)) return clearInterval(t);
        if (!w?.here || !w.settled || !next || speaking.current) return;
        clearInterval(t);
        w.show(next, () => setTimeout(() => !speaking.current && w.relax(), 4200), "[data-fennec-home]");
      }, 500);
    };
  }, [working]);

  // a way opened for the student: on the page it leads to, he shows what they came for
  useEffect(() => {
    const name = useCompanion.getState().pointTo;
    if (!name || gone || mode === "off") return;
    let tries = 0;
    const t = setInterval(() => {
      const w = walker.current;
      if (++tries > 14) return clearInterval(t);
      if (!w?.here || !w.settled || !find(name)) return;
      clearInterval(t);
      useCompanion.setState({ pointTo: null });
      present({ id: `shown:${name}`, weight: "useful", face: "happy", text: SHOWN[name] ?? "هذا اللي تبيه. اضغطه.", at: name, again: 0 });
    }, 500);
    return () => clearInterval(t);
  }, [pathname, gone, mode, present]);

  // thinking, every few seconds
  useEffect(() => {
    const tick = setInterval(() => {
      const w = walker.current;
      const now = performance.now();
      if (!w || document.hidden || speaking.current || going.current || useCompanion.getState().working || busyElsewhere()) return;
      const s = situation(pathname, ready);
      w.napping = s.focusing;
      const night = s.hour >= 23 || s.hour < 5;
      w.resting = night ? "sleepy" : "calm";
      const { mode: how, awayDay: off } = useCompanion.getState();
      // his place has come onto the screen, or gone from it
      if (how === "on" && off !== today() && !useCompanion.getState().busy) {
        if (!w.here && w.welcome) w.enter();
        setAway(!w.onScreen);
      }
      if (now - pressed.current < QUIET_MS || useToastStore.getState().toasts.length > 0 || useBackendStatus.getState().status === "waking") return;
      if (now - arrived.current < SETTLE * 1000 || (spoke !== null && Date.now() - spoke < APART)) return;
      const hint = pick(unasked(thoughts(s), s), useCompanion.getState(), Date.now(), spoke !== null ? ["must"] : only());
      if (!hint) return;
      heard(hint.id);
      spoke = Date.now();
      w.feel(hint.face, 5);
      say({ kind: "hint", hint, docked: true });
    }, 1500);
    return () => clearInterval(tick);
  }, [pathname, ready, only, heard, say]);

  // left alone, what he brought up folds into a dot on his ears
  useEffect(() => {
    if (speech?.kind !== "hint" || !speech.docked) return;
    const { hint } = speech;
    const t = setInterval(() => {
      if (held.current) return;
      setKept(hint);
      say(null);
    }, FOLD * 1000);
    // a press on the page, or news of what it did, comes before what he had to say
    const fold = () => {
      setKept(hint);
      say(null);
    };
    const onPress = (e: PointerEvent) => !(e.target as Element | null)?.closest?.("[data-companion]") && fold();
    window.addEventListener("pointerdown", onPress);
    const offToast = useToastStore.subscribe((s, before) => s.toasts.length > before.toasts.length && fold());
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", onPress);
      offToast();
    };
  }, [speech, say]);

  useEffect(() => {
    const press = () => (pressed.current = performance.now());
    window.addEventListener("pointerdown", press);
    window.addEventListener("keydown", press);
    return () => {
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("keydown", press);
    };
  }, []);

  // what happens on the page shows on him
  useEffect(() => {
    const offMood = useFennec.subscribe((s, before) => {
      const w = walker.current;
      if (!w || s.mood === before.mood) return;
      if (s.mood === "neutral") {
        if (speaking.current?.kind === "words") say(null);
        return;
      }
      w.feel(FACE_OF[s.mood], 3);
      if (s.words && w.here && speaking.current?.kind !== "hint") say({ kind: "words", text: s.words });
    });
    const offToast = useToastStore.subscribe((s, before) => {
      const t = s.toasts.at(-1);
      if (!t || s.toasts.length <= before.toasts.length) return;
      if (t.variant === "success") {
        walker.current?.feel("proud", 1.8);
        if (!speaking.current) walker.current?.perform("cheer");
      }
      if (t.variant === "error") walker.current?.feel("worried", 2.4);
    });
    return () => {
      offMood();
      offToast();
    };
  }, [say]);

  useEffect(() => {
    if (speech?.kind !== "words") return;
    const t = setTimeout(() => say(null), 2200);
    return () => clearTimeout(t);
  }, [speech, say]);

  /** «اشرح لي الصفحة»: he goes to each thing on it in turn. */
  const explain = (step = 0) => {
    const w = walker.current;
    const steps = guide(situation(pathname, ready));
    if (!w || step >= steps.length) {
      hush();
      w?.feel("happy", 1.6);
      return;
    }
    const el = find(steps[step].at);
    if (!el) return explain(step + 1);
    say(null);
    el.scrollIntoView({ block: "center", behavior: w.motion ? "smooth" : "auto" });
    const show = () => w.show(el, () => say({ kind: "guide", step, of: steps.length, text: steps[step].text }));
    setTimeout(() => (w.here ? show() : w.enter(show, true)), w.motion ? 450 : 0);
  };

  /** What they typed to him: a thing to do, and he takes them to its button; a question, and the chat has it. */
  const sendAsk = () => {
    const q = ask.trim();
    if (!q) return;
    setAsk("");
    const way = wayFor(q, situation(pathname, ready).hasPlan);
    hush();
    if (!way) {
      askChat.hand(q);
      return router.push("/chat");
    }
    if (way.path !== normalizePath(pathname)) {
      useCompanion.setState({ pointTo: way.at });
      return router.push(way.path);
    }
    if (way.at && find(way.at)) return present({ id: `shown:${way.at}`, weight: "useful", face: "happy", text: SHOWN[way.at] ?? "هذا اللي تبيه. اضغطه.", at: way.at, again: 0 });
    say({ kind: "words", text: "أنت فيها! كل شي عنها في هالصفحة." });
  };

  const act = (hint: Hint) => {
    if (hint.id.startsWith("guide:")) return explain();
    if (hint.absent) {
      // he writes it down himself, and says what it leaves
      const { code, day } = hint.absent;
      useAttendanceStore.getState().addAbsence(code, day, false);
      hush();
      walker.current?.feel("worried", 2.4);
      const left = remainingFor(code);
      return say({ kind: "words", text: left === null ? "سجّلتها عليك." : left > 0 ? `سجّلتها. باقي لك ${left === 1 ? "غياب واحد" : count(left, "غياب", "غيابات", "غيابين")}.` : "سجّلتها. ما بقى لك ولا غياب، انتبه." });
    }
    const el = find(hint.at);
    setKept(null);
    hush();
    walker.current?.feel("happy", 1.6);
    if (el && !hint.go) (el.matches("a,button") ? (el as HTMLElement) : el.querySelector<HTMLElement>("a,button"))?.click();
    else if (el?.matches("a,button")) (el as HTMLElement).click();
    else if (hint.go) router.push(hint.go);
  };

  const greet = () => {
    const w = walker.current;
    if (!w) return;
    if (speech?.kind === "menu") return hush();
    if (speech?.kind === "hint") return;
    // pressed after his line folded away: he says it again
    if (kept) return callBack();
    w.relax();
    w.hold = true;
    w.say("wave");
    setTimeout(() => w.say(null), 1300);
    w.feel("happy", 2);
    say({ kind: "menu", text: brief(situation(pathname, ready)) });
  };

  const advise = () => {
    const s = situation(pathname, ready);
    const all = thoughts(s);
    const hint = all.find((h) => h.weight !== "tip") ?? all[0];
    if (hint) return present(hint);
    say({ kind: "words", text: "ما عليك شي مستعجل. استمتع بيومك!" });
    walker.current?.relax();
  };

  const callBack = () => {
    if (kept) {
      say({ kind: "hint", hint: kept, docked: true });
      return setKept(null);
    }
    sendAway(null);
    const w = walker.current;
    // no place for him here: what he can do, at the foot of the page
    if (!w?.welcome) return say(speech?.kind === "menu" ? null : { kind: "menu", text: brief(situation(pathname, ready)) });
    setAway(false);
    walker.current?.enter(() => {
      walker.current?.feel("happy", 1.6);
      say({ kind: "words", text: "رجعت لك!" });
    });
  };

  // at the foot of the page: what he brought up himself, and all he says when he has no place to stand here
  const docked = Boolean(speech && ((speech.kind === "hint" && speech.docked) || (away && speech.kind !== "guide")));

  return (
    <div className={css.layer} data-companion>
      <div ref={ring} hidden className={css.ring} aria-hidden />
      <canvas ref={canvas} hidden className={css.body} aria-hidden />
      <Button ref={hit} hidden variant="bare" className={css.hit} aria-label="كلّم فطن" aria-expanded={speech?.kind === "menu"} onClick={greet} />
      <div
        ref={bubble}
        hidden={!speech}
        data-docked={docked || undefined}
        className={css.bubble}
        dir="rtl"
        onPointerEnter={() => (held.current = true)}
        onPointerLeave={() => (held.current = false)}
        onFocusCapture={() => (held.current = true)}
        onBlurCapture={() => (held.current = false)}
      >
        {/* no body on this page to say it: his face, so it is clear who is talking */}
        {docked && away && speech?.kind === "hint" && <LogoMark className="size-8 shrink-0" />}
        <p role="status" className="text-small font-semibold">
          {speech?.kind === "hint" ? speech.hint.text : speech?.text}
        </p>
        {speech?.kind === "hint" && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {speech.hint.label && (
              <Button variant="primary" size="sm" onClick={() => act(speech.hint)}>
                {speech.hint.label}
              </Button>
            )}
            <Button variant="quiet" size="sm" onClick={() => hush()}>
              {speech.hint.no ?? (speech.hint.label ? "مو الحين" : "فهمت")}
            </Button>
          </div>
        )}
        {speech?.kind === "guide" && (
          <div className="mt-2.5 flex items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => explain(speech.step + 1)}>
              {speech.step + 1 < speech.of ? "التالي" : "وصلت، شكرًا"}
            </Button>
            {speech.step + 1 < speech.of && (
              <Button variant="quiet" size="sm" onClick={() => hush()}>
                يكفي
              </Button>
            )}
            <span className="nums ms-auto text-caption text-ink-muted">{speech.step + 1} من {speech.of}</span>
          </div>
        )}
        {speech?.kind === "menu" && (
          <>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={advise}>
                وش أسوي الحين؟
              </Button>
              {guide(situation(pathname, ready)).length > 0 && (
                <Button size="sm" onClick={() => explain()}>
                  اشرح لي الصفحة
                </Button>
              )}
              <Button variant="quiet" size="sm" onClick={() => { sendAway(today()); hush(true); }}>
                روح ارتاح
              </Button>
            </div>
            <form
              className="mt-2.5 flex items-center gap-1 rounded-full border border-line-strong bg-surface p-1 focus-within:border-brand"
              onSubmit={(e) => {
                e.preventDefault();
                sendAsk();
              }}
            >
              <input value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="اسأل فطن أو اطلب مكان شي" placeholder="وين أسجّل غيابي؟" enterKeyHint="send" className="min-w-0 flex-1 bg-transparent px-3 text-small text-ink outline-none placeholder:text-ink-muted" />
              <IconButton type="submit" variant="primary" label="أرسل لفطن" disabled={!ask.trim()} className="size-8 shrink-0 rounded-full">
                <Send className="rotate-180" aria-hidden />
              </IconButton>
            </form>
            <Button variant="bare" className={css.close} aria-label="إغلاق" onClick={() => hush()}>
              <X className="size-4" aria-hidden />
            </Button>
          </>
        )}
      </div>
      {away && !docked && (
        <Button variant="bare" className={cn(css.tab, "focus-ring")} aria-label={kept ? "ناد فطن، عنده لك شي" : "ناد فطن"} title="ناد فطن" onClick={callBack}>
          <LogoMark className="size-9" />
          {kept && <span className={css.dot} aria-hidden />}
        </Button>
      )}
    </div>
  );
}
