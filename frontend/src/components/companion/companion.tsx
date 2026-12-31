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
import { X } from "lucide-react";
import { Walker } from "@/components/companion/walker";
import { situation } from "@/components/companion/situation";
import { Button } from "@/components/ds/button";
import { LogoMark } from "@/components/logo";
import { FACE_OF } from "@/components/fennec/actor";
import { brief, pick, thoughts, type Hint, type Weight } from "@/lib/companion";
import { dayKey } from "@/lib/day";
import { useLook } from "@/lib/look";
import { useToastStore } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useCompanion } from "@/store/companionStore";
import { useFennec } from "@/store/fennecStore";
import css from "./companion.module.css";

/** Seconds on a page before he brings anything up, and between two things. */
const SETTLE = 3.5;
const BETWEEN = 75;

type Speech = { kind: "hint"; hint: Hint } | { kind: "menu"; text: string } | { kind: "words"; text: string };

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
  /** On his way to say something. */
  const going = useRef(false);
  const arrived = useRef(0);
  const lastHint = useRef(0);
  const look = useLook((s) => s.look);
  const { mode, awayDay, heard, sendAway } = useCompanion();
  const busy = useCompanion((s) => s.busy > 0);

  const today = () => dayKey(new Date());
  const gone = awayDay !== null && awayDay === dayKey(new Date());
  const only = useCallback((): Weight[] => {
    const s = useCompanion.getState();
    return s.mode === "musts" || s.awayDay === today() ? ["must"] : ["must", "useful", "tip"];
  }, []);

  const say = useCallback((next: Speech | null) => {
    speaking.current = next;
    setSpeech(next);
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
        lastHint.current = performance.now();
        w.actor.face = hint.face;
        say({ kind: "hint", hint });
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
        if (r.top < 90 || r.bottom > window.innerHeight - 20) el.scrollIntoView({ block: "center", behavior: w.motion ? "smooth" : "auto" });
        setTimeout(() => w.show(el, tell), r.top < 90 || r.bottom > window.innerHeight - 20 ? 480 : 0);
      };
      if (w.here) start();
      else w.enter(start);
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
    w.chase = () => useCompanion.getState().follow;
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
    w.relax();
    if (busy || gone || mode !== "on") {
      if (w.here) w.vanish();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab that calls him back follows where he is
      setAway(!busy);
      return;
    }
    setAway(false);
    const t = setTimeout(() => w.enter(), w.here ? 0 : 700);
    return () => clearTimeout(t);
  }, [pathname, busy, gone, mode, say]);

  // thinking, every few seconds
  useEffect(() => {
    const tick = setInterval(() => {
      const w = walker.current;
      const now = performance.now();
      if (!w || document.hidden || speaking.current || going.current || (w.here && !w.settled) || busyElsewhere()) return;
      const s = situation(pathname, ready);
      w.napping = s.focusing;
      const night = s.hour >= 23 || s.hour < 5;
      w.resting = night ? "sleepy" : "calm";
      if (now - arrived.current < SETTLE * 1000 || s.focusing || (lastHint.current && now - lastHint.current < BETWEEN * 1000)) return;
      const hint = pick(thoughts(s), useCompanion.getState(), Date.now(), only());
      if (hint && (!useCompanion.getState().busy || hint.weight === "must")) present(hint);
    }, 1500);
    return () => clearInterval(tick);
  }, [pathname, ready, only, present]);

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
      if (t.variant === "success") walker.current?.feel("proud", 1.8);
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

  const act = (hint: Hint) => {
    const el = find(hint.at);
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
    sendAway(null);
    setAway(false);
    walker.current?.enter(() => {
      walker.current?.feel("happy", 1.6);
      say({ kind: "words", text: "رجعت لك!" });
    });
  };

  return (
    <div className={css.layer} data-companion>
      <div ref={ring} hidden className={css.ring} aria-hidden />
      <canvas ref={canvas} hidden className={css.body} aria-hidden />
      <Button ref={hit} hidden variant="bare" className={css.hit} aria-label="كلّم فطن" aria-expanded={speech?.kind === "menu"} onClick={greet} />
      <div ref={bubble} hidden={!speech} className={css.bubble} dir="rtl">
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
              {speech.hint.label ? "مو الحين" : "فهمت"}
            </Button>
          </div>
        )}
        {speech?.kind === "menu" && (
          <>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={advise}>
                وش أسوي الحين؟
              </Button>
              <Button size="sm" onClick={() => { hush(); router.push("/chat"); }}>
                أبي أسألك
              </Button>
              <Button variant="quiet" size="sm" onClick={() => { sendAway(today()); hush(true); }}>
                روح ارتاح
              </Button>
            </div>
            <Button variant="bare" className={css.close} aria-label="إغلاق" onClick={() => hush()}>
              <X className="size-4" aria-hidden />
            </Button>
          </>
        )}
      </div>
      {away && (
        <Button variant="bare" className={cn(css.tab, "focus-ring")} aria-label="ناد فطن" title="ناد فطن" onClick={callBack}>
          <LogoMark className="size-9" />
        </Button>
      )}
    </div>
  );
}
