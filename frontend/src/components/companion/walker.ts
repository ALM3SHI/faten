/**
 * Where فطن is on the screen, and how he gets about. He only ever stands on
 * something: the top of a box on the page, its side while he climbs, the ground
 * of a painting. The ways between them are worked out in lib/terrain.ts; here
 * they are walked, climbed and hopped. He can be picked up and thrown. It knows
 * nothing about the student: companion.tsx tells him what to do.
 */
import { Actor } from "@/components/fennec/actor";
import { coatOf, type Coat } from "@/components/fennec/draw";
import { ACTS, surge, through, type Face, type GaitName, type PoseName, type ActName } from "@/lib/fennec-pose";
import { CALM, LIVELY, pace } from "@/lib/pace";
import { INSET, route, under, type Box, type Side, type Step } from "@/lib/terrain";

const GRAVITY = 2600;
const HEADER = 64;
/** While he is nowhere to be seen, how often he looks whether that has changed. */
const AWAY = 400;
/** The canvas, in his units: room to turn over in the air. */
const BOX = { w: 210, h: 210, x: 105, y: 160 };

/** What he is on: the top of an element, or one of its sides (−1 left, 1 right). */
interface Place {
  el: Element;
  side: 0 | Side;
}
/** Boxes solid enough to stand on. */
const SOLID = "main .rounded-card, main .rounded-dialog, main [data-slot=card], main [data-ledge], main .key, main [data-fennec], [data-fennec-home], [data-bottom-nav], main .border.rounded-control";
/** A page that is read, like the conversation, marks itself: there he keeps to the places made for him. */
const KEPT = "[data-fennec-kept]";
const PLACES = "main [data-fennec-home], [data-bottom-nav]";
const isLine = (el: Element) => el.hasAttribute("data-fennec-home") || el.hasAttribute("data-bottom-nav");

export interface WalkerEvents {
  /** Thrown off the page. */
  onGone: () => void;
  onLand: (hard: boolean) => void;
}

type State = "away" | "ground" | "crouch" | "air" | "held" | "thrown" | "fall" | "corner";

export class Walker {
  readonly actor = new Actor();
  private g: CanvasRenderingContext2D;
  private coat: Coat;
  private dpr = 1;
  private frame = 0;
  private last = 0;
  private state: State = "away";
  private x = -80;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private spin = 0;
  private spinSpeed = 0;
  /** Thrown hard enough to mean it: nothing stops him before the edge of the page. */
  private flung = false;
  private dazed = false;
  private on: Place | null = null;
  /** Along what he is on: from its left, or down from its top. */
  private along = 0;
  /** Turned with the wall he is on, radians. */
  private lean = 0;
  private steps: Step[] = [];
  private arrive: (() => void) | null = null;
  private hurry = false;
  private checked = 0;
  private ids = new WeakMap<Element, number>();
  private known = new Map<number, Element>();
  private lastId = 0;
  private walk: { to: number; gait: GaitName; slide?: boolean; done?: () => void } | null = null;
  private leap: { place: Place; to: number; left: number; total: number; done?: () => void } | null = null;
  /** Round the top corner of a box: up over the edge, or off it and down the side. */
  private corner: { el: Element; side: Side; up: boolean; t: number; total: number; from: number; lean: number; done: () => void } | null = null;
  /** The speed he has now: he gathers it and loses it. */
  private pace = 0;
  private dust: { x: number; y: number; vx: number; vy: number; r: number; age: number }[] = [];
  private puff = 0;
  private wait = 0;
  private after: (() => void) | null = null;
  private grip: { dx: number; dy: number; id: number; moved: boolean; sx: number; sy: number } | null = null;
  private pointer: { x: number; y: number; vx: number; vy: number; t: number } | null = null;
  private strokes = 0;
  private strokeWay = 0;
  private idle = 0;
  private quiet = 0;
  private scrolled = 0;
  /** Since when he has been out of sight on his way, seconds. */
  private unseen = 0;
  private next = 6;
  private loop: ReturnType<typeof pace>;
  /** The last wait was a long one. */
  private rested = false;
  private look: { x: number; y: number; until: number } | null = null;
  private moods: { face: Face; until: number } | null = null;
  private pose: PoseName | null = null;
  private target: Element | null = null;
  /** In the app he stays on the lines made for him (data-fennec-home) and leaves them only to show something. */
  homeOnly = false;
  /** A small thing he does for himself, and how far into it he is. */
  private act: { name: ActName; t: number; now: number } | null = null;
  private off: (() => void)[] = [];
  resting: Face = "calm";
  napping = false;
  /** Holding still for a bubble or a menu. */
  hold = false;
  /** How fast the ground goes by under him, pixels a second to the right: he walks it to stay where he is (the landing page's road). */
  drift: (() => number) | null = null;
  /** The part of the page he keeps to; none, and all of it is his. */
  within: Element | null = null;
  /** What he takes for solid there. */
  solids = SOLID;

  constructor(
    private canvas: HTMLCanvasElement,
    private hit: HTMLElement,
    private ring: HTMLElement,
    private bubble: HTMLElement,
    private events: WalkerEvents,
    readonly size: number,
    readonly motion: boolean,
  ) {
    this.g = canvas.getContext("2d")!;
    this.coat = coatOf(canvas);
    this.fit();
    const on = <K extends keyof WindowEventMap>(name: K, f: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(name, f, { passive: true });
      this.off.push(() => window.removeEventListener(name, f));
    };
    on("pointermove", (e) => this.track(e));
    on("keydown", () => (this.quiet = 0));
    on("scroll", () => {
      this.quiet = 0;
      this.scrolled = performance.now();
      if (this.state !== "away") this.loop.wake();
    });
    on("resize", () => this.fit());
    on("focusin", (e) => {
      const el = e.target as Element;
      if (el.matches?.("input,textarea,select") && !hit.parentElement?.contains(el)) this.glance(el, 2.5);
    });
    const down = (e: PointerEvent) => this.grab(e);
    const up = (e: PointerEvent) => this.release(e);
    hit.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    this.off.push(() => {
      hit.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    });
    // a hand's device draws him thirty times a second; more is seen only on a large screen
    const swift = window.matchMedia("(pointer: coarse)").matches ? LIVELY : 14;
    this.loop = pace((now) => {
      const since = now - (this.last || now);
      const scrolling = now - this.scrolled < 250;
      const still = this.state === "away" || (this.state === "ground" && !this.walk && !this.wait);
      const every = scrolling ? 0 : still ? LIVELY : swift;
      if (this.last && since < every - 4) return 0;
      this.last = now;
      // awake again after a rest, the time that passed is real; in a slow frame it is not
      this.step(Math.min(this.rested ? 0.2 : 0.045, since / 1000), now / 1000);
      const out = this.state === "away" || (still && !this.onScreen);
      this.rested = !scrolling && (out || (still && this.actor.calm && !this.act));
      return out && !scrolling ? AWAY : this.rested ? CALM : every <= 20 ? 0 : every;
    });
  }

  /** Something is asked of him: at once, not at the end of a rest. */
  private stir() {
    if (this.rested) this.last = performance.now() - 16;
    this.rested = false;
    this.loop.wake();
  }

  stop() {
    if (this.grip) {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }
    this.loop.stop();
    this.off.forEach((f) => f());
  }

  recolour() {
    this.coat = coatOf(this.canvas);
  }

  private get scale() {
    return this.size / 100;
  }

  private fit() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [BOX.w * this.scale, BOX.h * this.scale];
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  // ── the page as boxes ──────────────────────────────────────────────
  private idOf(el: Element) {
    let id = this.ids.get(el);
    if (!id) {
      id = ++this.lastId;
      this.ids.set(el, id);
    }
    this.known.set(id, el);
    return id;
  }

  /** Every box within a screen of the window that one can see to be a box. */
  private boxes(extra?: Element): Box[] {
    const H = window.innerHeight;
    const out: Box[] = [];
    this.known.clear();
    const all = new Set<Element>(document.querySelectorAll(document.querySelector(KEPT) ? PLACES : this.solids));
    if (this.on) all.add(this.on.el);
    if (extra) all.add(extra);
    for (const el of all) {
      if (this.within && !this.within.contains(el)) continue;
      const r = el.getBoundingClientRect();
      const line = isLine(el);
      if (r.width < 54 || (!line && r.height < 26) || r.bottom < -H || r.top > H * 2) continue;
      if (!line && el !== extra && !this.solid(el)) continue;
      // one box in another's place counts once
      if (out.some((b) => Math.abs(b.left - r.left) < 6 && Math.abs(b.top - r.top) < 6 && Math.abs(b.right - r.right) < 6 && Math.abs(b.bottom - r.bottom) < 6)) continue;
      out.push({ id: this.idOf(el), left: r.left, right: r.right, top: r.top, bottom: line ? r.top : r.bottom, line });
      if (out.length > 70) break;
    }
    return out;
  }

  /** It has an edge to stand on: a border, a shadow, or a colour of its own. */
  private seen = new WeakMap<Element, boolean>();
  private solid(el: Element) {
    let yes = this.seen.get(el);
    if (yes === undefined) {
      const c = getComputedStyle(el);
      const clear = (v: string) => v === "transparent" || /^rgba\(.*, 0\)$|\/ ?0\)$/.test(v);
      yes = c.visibility !== "hidden" && Number(c.opacity) > 0.3 && ((parseFloat(c.borderTopWidth) > 0 && !clear(c.borderTopColor)) || !clear(c.backgroundColor) || c.backgroundImage !== "none" || el.hasAttribute("data-stage") || el.getAttribute("data-ledge") === "roof");
      this.seen.set(el, yes);
    }
    return yes;
  }

  /** Tops he can be seen on: under the header, over the bottom of the window. */
  private high() {
    return HEADER + this.size * 1.02;
  }
  private low() {
    const nav = document.querySelector("[data-bottom-nav]")?.getBoundingClientRect();
    return (nav && nav.height && nav.top < window.innerHeight ? nav.top : window.innerHeight) + 1;
  }
  private inView(b: Box) {
    return b.top >= this.high() && b.top <= this.low() && b.right > this.size * 0.4 && b.left < window.innerWidth - this.size * 0.4;
  }

  /** Where on a box: the part of it a home asks for, or all of it. */
  private spot(el: Element, k: number) {
    const w = el.getBoundingClientRect().width;
    const d = (el as HTMLElement).dataset;
    const [from, to] = d?.fennecHome ? [Number(d.from ?? 0.1), Number(d.to ?? 0.9)] : [0.04, 0.96];
    const half = Math.min(w / 2, this.size * 0.42);
    return Math.max(half, Math.min(w - half, w * (from + (to - from) * k)));
  }

  /** The page's own place for him, when it is on the screen. */
  private home(boxes: Box[]): Box | null {
    return boxes.find((b) => b.line && this.known.get(b.id)?.hasAttribute("data-fennec-home") && this.inView(b)) ?? null;
  }

  /** How much of what is there to press or read he would stand in front of, 0 to 7. */
  private hides(x: number, y: number) {
    const s = this.size;
    let n = 0;
    // the whole of him, tail and ears too, on whichever side they are
    for (const [dx, dy] of [[-0.5, 0.22], [-0.25, 0.12], [0.25, 0.12], [0.5, 0.22], [-0.1, 0.38], [0.15, 0.4], [-0.25, 0.68], [0.1, 0.68], [0.35, 0.68], [0.1, 0.92]]) {
      for (const el of document.elementsFromPoint(x + dx * s, y - dy * s)) {
        if (el === this.canvas || this.hit.parentElement?.contains(el)) continue;
        if (el.closest("a,button,input,select,textarea,label,[role=button],[role=tab]") && !el.matches("[type=range]")) n += 1.4;
        else if ([...el.childNodes].some((c) => c.nodeType === 3 && c.textContent?.trim())) n += 1;
        break;
      }
    }
    return n;
  }
  private clear(x: number, y: number) {
    return this.hides(x, y) === 0;
  }

  /** The best place to be now: home, else a clear top not far, nearer the middle of the window. */
  private rest(boxes: Box[], anywhere = false): { box: Box; x: number } | null {
    const home = this.home(boxes);
    if (home) return { box: home, x: home.left + this.spot(this.known.get(home.id)!, 0.2 + Math.random() * 0.6) };
    if (this.homeOnly && !anywhere) return null;
    const places: { box: Box; x: number; cost: number }[] = [];
    for (const box of boxes) {
      if (!this.inView(box) || box.right - box.left < this.size * 0.8) continue;
      for (const k of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
        const x = box.left + this.spot(this.known.get(box.id)!, k);
        const cut = x < this.size * 0.62 || x > window.innerWidth - this.size * 0.62 ? 200 : 0;
        places.push({ box, x, cost: cut + Math.abs(box.top - window.innerHeight * 0.6) + Math.abs(x - this.x) * 0.25 });
      }
    }
    // the nearest first, and no further once nothing nearer could be better
    places.sort((a, b) => a.cost - b.cost);
    let best: (typeof places)[number] | null = null;
    for (const p of places) {
      if (best && p.cost >= best.cost) break;
      const cost = p.cost + this.hides(p.x, p.box.top - 2) * 260;
      if (!best || cost < best.cost) best = { ...p, cost };
    }
    return best;
  }

  // ── orders ─────────────────────────────────────────────────────────
  get here() {
    return this.state !== "away";
  }
  /** On a top, doing nothing that cannot be left. */
  get settled() {
    return this.state === "ground" && !this.walk && !this.wait && !this.steps.length && this.on?.side === 0;
  }
  get flying() {
    return this.state === "held" || this.state === "thrown" || this.state === "fall";
  }

  /** Come in: down from over the window onto something, or simply be there when nothing may move. */
  /** `anywhere`: he was asked to show something on a page with no place of his own. */
  enter(done?: () => void, anywhere = false) {
    this.stir();
    if (this.state !== "away") return done?.();
    const at = this.rest(this.boxes(), anywhere);
    if (!at) {
      // nothing on the page to stand on yet
      this.waiting = done ?? (() => {});
      return;
    }
    this.waiting = null;
    this.canvas.hidden = this.hit.hidden = false;
    this.spin = this.lean = 0;
    const place: Place = { el: this.known.get(at.box.id)!, side: 0 };
    if (!this.motion) {
      this.place(place, at.x - at.box.left);
      return done?.();
    }
    this.x = at.x;
    this.y = -10;
    this.actor.dir = Math.random() < 0.5 ? 1 : -1;
    this.dropTo(place, at.x - at.box.left, done);
  }
  /** Asked in while there was no ground. */
  waiting: (() => void) | null = null;

  /** Off the end of what he is on, and out by the bottom of the window. */
  leave(done?: () => void) {
    this.target = null;
    this.pose = null;
    this.hold = false;
    this.steps = [];
    const end = () => {
      this.vanish();
      done?.();
    };
    if (!this.motion || this.state !== "ground" || !this.on) return end();
    const r = this.on.el.getBoundingClientRect();
    this.walkTo(this.along < r.width / 2 ? INSET : r.width - INSET, "trot", () => {
      this.gone = end;
      this.state = "fall";
      this.actor.posture = "leap";
      this.vx = this.actor.dir * 260;
      this.vy = -520;
    });
  }
  private gone: (() => void) | null = null;

  vanish() {
    this.state = "away";
    this.walk = this.leap = this.after = this.corner = null;
    this.actor.shape = null;
    this.steps = [];
    this.on = null;
    this.gone = null;
    this.waiting = null;
    this.wait = 0;
    this.canvas.hidden = this.hit.hidden = this.ring.hidden = true;
    this.x = -300;
  }

  private place(on: Place, along: number) {
    // onto the inner face of a box he turns with the corner, not edge-on in the middle of it
    if (on.side && Math.abs(this.leanOf(on) - this.lean) > 1) this.actor.turnNow = true;
    this.on = on;
    this.along = along;
    this.state = "ground";
    this.corner = null;
    this.actor.gait = null;
    this.actor.shape = null;
    this.vx = this.vy = this.spin = 0;
    [this.x, this.y] = this.point(on, along);
  }

  private point({ el, side }: Place, along: number): [number, number] {
    const r = el.getBoundingClientRect();
    return side ? [side < 0 ? r.left : r.right, r.top + along] : [r.left + along, r.top];
  }

  /** Outside the box when there is room beside it, else on its inner face. */
  private leanOf({ el, side }: Place) {
    if (!side) return 0;
    const r = el.getBoundingClientRect();
    const room = side < 0 ? r.left : window.innerWidth - r.right;
    return (room > this.size * 0.55 ? side : -side) * (Math.PI / 2);
  }

  private walkTo(to: number, gait: GaitName, done?: () => void, slide = false) {
    this.pose = null;
    if (Math.abs(to - this.along) < 5) {
      this.walk = null;
      return done?.();
    }
    this.walk = { to, gait, slide, done };
    const ahead = to > this.along ? 1 : -1;
    // up a wall his head is up: which way he faces depends on the wall he leans on
    const lean = this.on ? this.leanOf(this.on) : 0;
    this.actor.dir = (lean ? (lean < 0 ? -ahead : ahead) : ahead) as 1 | -1;
    this.idle = 0;
  }

  private dropTo(place: Place, to: number, done?: () => void) {
    const [, y] = this.point(place, to);
    this.on = null;
    this.state = "air";
    this.actor.gait = null;
    this.actor.posture = "leap";
    const left = Math.max(0.3, Math.min(0.62, Math.sqrt(Math.max(1, y - this.y) / 1500)));
    this.leap = { place, to, left, total: left, done };
  }

  private jump(place: Place, to: number, done?: () => void) {
    this.state = "crouch";
    this.actor.gait = null;
    this.actor.posture = "crouch";
    const [x, y] = this.point(place, to);
    if (Math.abs(x - this.x) > 8 && !this.lean && !place.side) this.actor.dir = x > this.x ? 1 : -1;
    this.pause(this.hurry ? 0.07 : 0.17, () => {
      const far = Math.hypot(x - this.x, y - this.y);
      this.state = "air";
      this.actor.posture = "leap";
      this.actor.nudge("stretch", 1.8);
      if (!this.lean) this.kick(4);
      const left = Math.min(0.62, 0.29 + far / 900);
      this.leap = { place, to, left, total: left, done };
    });
  }

  /** Get to `x` on a box by the ways the page has. False when it has none. */
  private travel(box: Box, x: number, boxes: Box[], done?: () => void, hurry = false): boolean {
    if (this.state !== "ground" && this.state !== "crouch") return false;
    if (!this.motion) {
      this.place({ el: this.known.get(box.id)!, side: 0 }, x - box.left);
      done?.();
      return true;
    }
    if (!this.on || this.on.side) return false;
    const steps = route(boxes, this.idOf(this.on.el), this.x, box.id, x, { size: this.size, width: window.innerWidth });
    if (!steps) return false;
    this.steps = steps;
    this.ways = new Map(steps.map((s) => [s.on, this.known.get(s.on)!]));
    this.arrive = done ?? null;
    this.hurry = hurry;
    this.idle = 0;
    this.next1();
    return true;
  }
  private ways = new Map<number, Element>();

  /** The next step of the way. Boxes move with the page, so each is measured as it comes. */
  private next1() {
    // the page has moved on: where he was going is no longer to be seen
    const end = this.steps[this.steps.length - 1];
    const goal = end && this.ways.get(end.on)?.getBoundingClientRect();
    if (!this.hold && this.on?.side === 0 && goal && (goal.top < HEADER || goal.top > this.low())) {
      this.steps = [];
      this.arrive = null;
      this.hurry = false;
      return;
    }
    const step = this.steps.shift();
    if (!step) {
      const f = this.arrive;
      this.arrive = null;
      this.hurry = false;
      return f?.();
    }
    const el = this.ways.get(step.on);
    if (!el?.isConnected) return this.lost();
    const r = el.getBoundingClientRect();
    const go = () => this.next1();
    const pace = (d: number): GaitName => (this.hurry || d > 300 ? "run" : "trot");
    if (step.move === "walk") {
      // «to» was in the window's pixels when the way was found; the box may have moved since
      const to = Math.max(INSET, Math.min(r.width - INSET, step.to - r.left));
      return this.walkTo(to, pace(Math.abs(to - this.along)), go);
    }
    if (step.move === "hop") return this.jump({ el, side: 0 }, Math.max(INSET, Math.min(r.width - INSET, step.to - r.left)), go);
    const place: Place = { el, side: step.side };
    if (step.move === "down") return this.over(el, step.side, () => this.walkTo(Math.max(this.size * 0.3, r.height - this.size * 0.22), "run", go, true));
    if (this.on?.el === el && this.on.side === step.side) return this.climb(el, step.side, go);
    // he measures it with his eyes, then goes for it
    const foot = Math.max(this.size * 0.36, r.height - this.size * 0.42);
    // faced the way that puts his head up once he is on it
    this.actor.dir = this.leanOf(place) < 0 ? 1 : -1;
    this.actor.posture = "lookUp";
    this.actor.gaze = { x: this.actor.dir * 16, y: -90 };
    this.state = "crouch";
    this.pause(this.hurry ? 0.06 : 0.42, () =>
      this.jump(place, foot, () => {
        this.actor.posture = "cling";
        this.actor.nudge("stretch", -1.6);
        this.pause(this.hurry ? 0.03 : 0.16, () => this.climb(el, step.side, go));
      }),
    );
  }

  /** From where he hangs on a side, hand over hand to its edge, and over it. */
  private climb(el: Element, side: Side, done: () => void) {
    this.walkTo(this.size * 0.3, "climb", () => {
      const lean = this.lean;
      this.actor.gait = null;
      this.state = "corner";
      this.corner = { el, side, up: true, t: 0, total: this.hurry ? 0.34 : 0.66, from: this.along, lean, done };
    });
  }

  /** At the end of a top: a look over it, then round and down. */
  private over(el: Element, side: Side, done: () => void) {
    this.actor.dir = side;
    this.actor.gait = null;
    this.actor.posture = "lookOver";
    this.state = "crouch";
    this.pause(this.hurry ? 0.05 : 0.34, () => {
      this.state = "corner";
      this.corner = { el, side, up: false, t: 0, total: this.hurry ? 0.22 : 0.36, from: this.size * 0.34, lean: this.leanOf({ el, side }), done };
    });
  }

  /** One frame of the way round a corner; measured from the corner itself, wherever the page has moved it. */
  private turnCorner(dt: number) {
    const c = this.corner!;
    if (!c.el.isConnected) return this.lost();
    const r = c.el.getBoundingClientRect();
    const edge = c.side < 0 ? r.left : r.right;
    const inward = -c.side * this.size * 0.3;
    c.t += dt;
    const k = Math.min(1, c.t / c.total);
    const ease = (v: number) => {
      const n = Math.max(0, Math.min(1, v));
      return n * n * (3 - 2 * n);
    };
    if (c.up) {
      // a moment hanging by the arms, then the chest comes up, then the rest of him over it
      const rise = ease((k - 0.22) / 0.55);
      const across = ease((k - 0.4) / 0.6);
      this.x = edge + inward * across;
      this.y = r.top + c.from * (1 - rise) + Math.sin(Math.min(1, k / 0.22) * Math.PI) * 2;
      this.lean = c.lean * (1 - ease((k - 0.28) / 0.62));
      this.actor.shape = through(["cling", "hang", "hang", "haul", "crouch", "stand"], k);
    } else {
      const drop = ease((k - 0.25) / 0.75);
      this.x = edge + inward * 0.5 * (1 - ease(k / 0.6));
      this.y = r.top + c.from * drop - Math.sin(k * Math.PI) * this.size * 0.05;
      this.lean = c.lean * ease(k / 0.85);
      this.actor.shape = through(["lookOver", "tuck", "slide"], k);
    }
    if (k < 1) return;
    const { el, side, up, done, from } = c;
    this.corner = null;
    const lean = this.lean;
    if (up) this.place({ el, side: 0 }, side < 0 ? this.size * 0.3 : r.width - this.size * 0.3);
    else this.place({ el, side }, from);
    this.lean = up ? 0 : lean;
    this.actor.posture = up ? "stand" : "slide";
    done();
  }

  /** A little dust off his feet. */
  private kick(n: number, push = 0) {
    for (let i = 0; i < n; i++) this.dust.push({ x: this.x + (Math.random() - 0.5) * this.size * 0.4, y: this.y - 1, vx: (Math.random() - 0.5) * 70 + push, vy: -10 - Math.random() * 34, r: 1.6 + Math.random() * 2.6, age: 0 });
  }

  /** The way is gone (the page changed under him): fall to what is there. */
  private lost() {
    this.steps = [];
    this.walk = null;
    this.arrive = null;
    this.hurry = false;
    this.actor.gait = null;
    if (this.state === "ground" || this.state === "crouch") {
      this.wait = 0;
      this.after = null;
      this.vx = 0;
      this.vy = 0;
      this.state = "fall";
      this.actor.posture = "tumble";
    }
  }

  private pause(s: number, then: () => void) {
    this.wait = s;
    this.after = then;
  }

  /** How much there is to read or press where he and his words would be. */
  private covers(x: number, y: number, target: Element) {
    const s = this.size;
    const w = Math.min(300, window.innerWidth - 20);
    const bx = Math.max(10, Math.min(window.innerWidth - w - 10, x - w / 2));
    const by = y - s * 1.04 - 120;
    const points: [number, number, number][] = [[-0.3, 0.15, 2], [0.3, 0.15, 2], [0, 0.4, 2], [-0.15, 0.65, 2], [0.2, 0.65, 2], [0, 0.95, 1]].map(([dx, dy, n]) => [x + dx * s, y - dy * s, n]);
    for (const k of [0.08, 0.35, 0.65, 0.92]) for (const v of [15, 60, 105]) points.push([bx + w * k, by + v, 1]);
    let cost = by < HEADER ? 6 : 0;
    for (const [px, py, n] of points) {
      const el = document.elementsFromPoint(px, py).find((e) => e !== this.canvas && !this.hit.parentElement?.contains(e));
      if (!el) continue;
      if (target.contains(el)) cost += n * 2;
      else if (el.closest("a,button,input:not([type=range]),select,textarea,label,[role=button],[role=tab]")) cost += n * 1.5;
      else if ([...el.childNodes].some((c) => c.nodeType === 3 && c.textContent?.trim())) cost += n;
    }
    return cost;
  }

  /** Stand where he hides least, near an element, and show it. `done` when he is there. `on`: only on these. */
  show(el: Element, done: () => void, on = "") {
    this.hold = true;
    this.quiet = 0;
    const r = el.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    const boxes = this.boxes(el);
    const mine = this.idOf(el);
    const options: { box: Box; x: number; cost: number; down: boolean }[] = [];
    for (const box of boxes) {
      const mineIsIt = box.id === mine;
      const at = this.known.get(box.id)!;
      if (!this.inView(box) || (on ? !at.matches(on) : !mineIsIt && box.top < r.top - 10)) continue; // from above he cannot show it
      const down = mineIsIt || box.top < r.top - 10;
      for (const k of box.right - box.left > this.size * 2.4 ? [0.08, 0.3, 0.5, 0.7, 0.92] : [0.5]) {
        const x = box.left + this.spot(at, k);
        const near = Math.hypot(x - mid, box.top - r.bottom) / 170;
        options.push({ box, x, down, cost: this.covers(x, box.top, el) + (mineIsIt ? 0 : near) + (box.line ? 0 : 0.6) });
      }
    }
    options.sort((a, b) => a.cost - b.cost);
    this.reachFirst(options, boxes, (o) => {
      this.actor.dir = mid >= this.x ? 1 : -1;
      this.target = el;
      this.pose = o?.down ? "pointDown" : "point";
      this.look = null;
      done();
    });
  }

  /** To say something about nothing on this page: where he and his words hide least. */
  settle(done: () => void) {
    this.hold = true;
    this.pose = null;
    this.quiet = 0;
    const nothing = document.createElement("i");
    const boxes = this.boxes();
    const options = boxes
      .filter((b) => this.inView(b))
      .flatMap((box) =>
        [0.05, 0.3, 0.5, 0.7, 0.95].map((k) => {
          const x = box.left + this.spot(this.known.get(box.id)!, k);
          return { box, x, down: false, cost: this.covers(x, box.top, nothing) + (box.line ? 0 : 1) + Math.hypot(x - this.x, box.top - this.y) / 500 };
        }),
      )
      .sort((a, b) => a.cost - b.cost);
    this.reachFirst(options, boxes, done);
  }

  /** The best of the places there is a way to; when there is none, he comes down onto the best. */
  private reachFirst<T extends { box: Box; x: number }>(options: T[], boxes: Box[], done: (o?: T) => void) {
    this.steps = [];
    this.walk = null;
    for (const o of options.slice(0, 14)) if (this.travel(o.box, o.x, boxes, () => done(o))) return;
    const [first] = options;
    if (!first) return done();
    this.fresh({ el: this.known.get(first.box.id)!, side: 0 }, first.x - first.box.left, () => done(first));
  }

  /** Off the bottom and in again from the top: how he gets where no way leads. */
  private fresh(place: Place, to: number, done?: () => void) {
    if (!this.motion) {
      this.place(place, to);
      return done?.();
    }
    this.x = this.point(place, to)[0];
    this.y = -10;
    this.lean = this.spin = 0;
    this.dropTo(place, to, done);
  }

  /** Do a small thing, where he is, unless he is on his way. */
  perform(name: ActName, now = performance.now() / 1000) {
    if (this.motion && this.state === "ground" && !this.on?.side && !this.walk && !this.wait) this.act = { name, t: 0, now };
  }

  /** There is a place for him on the screen now. */
  get welcome() {
    return this.home(this.boxes()) !== null;
  }
  /** He can be seen: not only here, but within the window. */
  get onScreen() {
    return this.here && this.y > this.high() - this.size * 0.3 && this.y < this.low() + this.size * 0.4;
  }

  /** Done showing: back to his own business, and to his own place. */
  relax() {
    this.stir();
    if (this.homeOnly && this.state === "ground" && this.on && !(this.on.el as HTMLElement).dataset?.fennecHome) {
      const boxes = this.boxes();
      const at = this.home(boxes);
      if (at) this.reachFirst([{ box: at, x: at.left + this.spot(this.known.get(at.id)!, 0.5) }], boxes, () => {});
      else this.leave();
    }
    this.target = null;
    this.pose = null;
    this.hold = false;
    this.next = 1.2;
  }

  feel(face: Face, seconds = 1.8) {
    this.stir();
    this.moods = { face, until: performance.now() / 1000 + seconds };
    this.quiet = 0;
    if (face === "proud") this.hop();
  }

  hop() {
    this.stir();
    if (this.state !== "ground" || this.walk || !this.motion || !this.on || this.on.side) return;
    this.state = "air";
    this.actor.posture = "leap";
    this.actor.nudge("stretch", 2);
    this.leap = { place: this.on!, to: this.along, left: 0.44, total: 0.44 };
  }

  say(pose: PoseName | null) {
    this.stir();
    this.pose = pose;
  }

  private glance(el: Element, seconds: number) {
    const r = el.getBoundingClientRect();
    this.look = { x: r.left + r.width / 2, y: r.top + r.height / 2, until: performance.now() / 1000 + seconds };
  }

  // ── the hand ───────────────────────────────────────────────────────
  private track(e: PointerEvent) {
    const now = performance.now();
    const p = this.pointer;
    const dt = p ? Math.max(1, now - p.t) / 1000 : 1;
    const [vx, vy] = p ? [(e.clientX - p.x) / dt, (e.clientY - p.y) / dt] : [0, 0];
    this.pointer = { x: e.clientX, y: e.clientY, vx: p ? p.vx * 0.6 + vx * 0.4 : 0, vy: p ? p.vy * 0.6 + vy * 0.4 : 0, t: now };
    this.quiet = 0;
    const grip = this.grip;
    if (grip) {
      if (!grip.moved && Math.hypot(e.clientX - grip.sx, e.clientY - grip.sy) > 6) {
        grip.moved = true;
        this.walk = this.leap = this.after = this.corner = null;
    this.actor.shape = null;
        this.steps = [];
        this.arrive = null;
        this.on = null;
        this.lean = 0;
        this.wait = 0;
        this.target = null;
        this.pose = null;
        this.state = "held";
        this.actor.gait = null;
        this.actor.posture = "held";
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
      }
    } else if (this.state === "ground" && p && Math.hypot(e.clientX - this.x, e.clientY - (this.y - this.size * 0.5)) < this.size * 0.55) {
      // to and fro over him, slowly: that is stroking
      const way = Math.sign(e.clientX - p.x);
      if (way && way !== this.strokeWay) {
        this.strokeWay = way;
        if (++this.strokes === 5) {
          this.strokes = 0;
          this.actor.wag = 1;
          this.feel("love", 2.4);
        }
      }
    } else this.strokes = 0;
  }

  private grab(e: PointerEvent) {
    this.stir();
    if (e.button !== 0) return;
    e.preventDefault();
    this.grip = { dx: e.clientX - this.x, dy: e.clientY - this.y, id: e.pointerId, moved: false, sx: e.clientX, sy: e.clientY };
    this.hit.setPointerCapture?.(e.pointerId);
  }

  private release(e: PointerEvent) {
    const grip = this.grip;
    if (!grip || grip.id !== e.pointerId) return;
    this.grip = null;
    if (!grip.moved) return; // the button's own click says so, for the keyboard too
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
    const p = this.pointer;
    const fresh = p && performance.now() - p.t < 90;
    this.vx = fresh ? Math.max(-3400, Math.min(3400, p.vx)) : 0;
    this.vy = fresh ? Math.max(-2600, Math.min(2600, p.vy)) : 0;
    // hard, or let go at the edge on the way out: on a phone there is no room to throw
    const W = window.innerWidth;
    const right = (e.clientX > W * 0.88 && this.vx > 120) || e.clientX > W - 26;
    const left = (e.clientX < W * 0.12 && this.vx < -120) || e.clientX < 26;
    this.flung = Math.abs(this.vx) > 950 || right || left;
    if (right || left) this.vx = (right ? 1 : -1) * Math.max(700, Math.abs(this.vx));
    this.spinSpeed = Math.abs(this.vx) > 420 ? this.vx * 0.0075 : 0;
    this.state = "thrown";
    this.actor.posture = "tumble";
    if (!this.motion) this.drop();
    // a press that moved him is not a press
    const eat = (c: MouseEvent) => c.stopPropagation();
    window.addEventListener("click", eat, { capture: true });
    setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 60);
  }

  /** Straight down to whatever is under him. */
  private drop() {
    const boxes = this.boxes();
    const box = under(boxes, this.x, this.y) ?? this.rest(boxes)?.box;
    if (box) this.place({ el: this.known.get(box.id)!, side: 0 }, Math.max(INSET, Math.min(box.right - box.left - INSET, this.x - box.left)));
  }

  // ── every frame ────────────────────────────────────────────────────
  private step(dt: number, now: number) {
    if (this.state === "away") {
      // asked in while the page had nothing to stand on
      if (this.waiting && now - this.checked > 0.5) {
        this.checked = now;
        this.enter(this.waiting);
      }
      return;
    }
    const { actor } = this;
    let speed = 0;
    const drift = this.drift?.() ?? 0;
    if (Math.abs(drift) > 60) this.keepToTheRoad();
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = 0;
        const f = this.after;
        this.after = null;
        f?.();
      }
    }

    if (this.state === "held" && this.pointer && this.grip) {
      // from the scruff, a little behind the hand
      const [tx, ty] = [this.pointer.x, this.pointer.y + this.size * 0.56];
      const k = Math.min(1, dt * 20);
      const [ox, oy] = [this.x, this.y];
      this.x += (tx - this.x) * k;
      this.y += (ty - this.y) * k;
      const [vx, vy] = [(this.x - ox) / dt, (this.y - oy) / dt];
      this.spin += (Math.max(-0.9, Math.min(0.9, vx * -0.0009)) - this.spin) * Math.min(1, dt * 9);
      actor.wind = { x: vx / this.scale, y: vy / this.scale };
      actor.face = Math.hypot(vx, vy) > 900 ? "surprised" : "worried";
    } else if (this.state === "thrown" || this.state === "fall") {
      this.vy += GRAVITY * dt;
      const before = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.spin += this.spinSpeed * dt;
      actor.wind = { x: this.vx / this.scale, y: this.vy / this.scale };
      actor.face = this.gone ? "happy" : "surprised";
      const W = window.innerWidth;
      if (!this.gone && !this.flung && this.vy > 0) {
        // onto the first top he passes
        const box = this.boxes().find((b) => before <= b.top + 1 && this.y >= b.top && this.x > b.left && this.x < b.right && b.top > HEADER);
        if (box) {
          this.y = box.top;
          const hard = Math.abs(this.vx) > 420 || this.vy > 1500;
          if (hard && this.vy > 520) {
            this.vy *= -0.38;
            this.vx *= 0.6;
            this.spinSpeed = this.vx * 0.009;
            this.dazed = true;
            actor.nudge("stretch", -2.4);
          } else {
            this.place({ el: this.known.get(box.id)!, side: 0 }, this.x - box.left);
            this.touch(this.dazed);
            this.dazed = false;
          }
        }
      }
      if (this.state === "thrown" || this.state === "fall") {
        if (!this.flung && !this.gone && (this.x < 0 || this.x > W)) {
          this.x = Math.max(1, Math.min(W - 1, this.x));
          this.vx *= -0.5;
          this.spinSpeed *= -0.6;
        }
        const aside = this.x < -this.size || this.x > W + this.size;
        if (this.flung && (aside || this.y > window.innerHeight + this.size * 1.4)) {
          this.flung = false;
          this.vanish();
          this.events.onGone();
          return;
        }
        if (this.y > window.innerHeight + this.size * 1.4) {
          const { gone } = this;
          if (gone) return gone();
          // he missed everything: in again from the top
          const at = this.rest(this.boxes());
          this.spin = this.spinSpeed = 0;
          this.dazed = false;
          if (at) this.fresh({ el: this.known.get(at.box.id)!, side: 0 }, at.x - at.box.left);
          else return this.vanish();
        }
      }
    } else if (this.state === "corner" && this.corner) {
      actor.wind = { x: 0, y: 0 };
      this.turnCorner(dt);
    } else if (this.state === "air" && this.leap) {
      // aimed anew every frame, so a page that scrolls does not leave him in the air
      const { leap } = this;
      if (!leap.place.el.isConnected) {
        this.leap = null;
        this.state = "fall";
        return;
      }
      const [tx, ty] = this.point(leap.place, leap.to);
      leap.left -= dt;
      const left = Math.max(0.001, leap.left);
      this.vx = (tx - this.x) / left;
      this.vy = (ty - this.y) / left - (GRAVITY * left) / 2;
      this.x += this.vx * Math.min(dt, left);
      this.y += this.vy * dt + (GRAVITY * dt * dt) / 2;
      actor.wind = { x: this.vx / this.scale, y: this.vy / this.scale };
      this.spin = Math.max(-0.4, Math.min(0.4, (Math.abs(this.vx) > 30 ? this.vy : 0) * 0.0004)) * actor.dir;
      const k = 1 - leap.left / leap.total;
      const to = this.leanOf(leap.place);
      this.lean += (to - this.lean) * Math.min(1, dt * (to ? 9 + 14 * k : 13));
      // one motion through the whole of it: off his hind legs, legs up, arms out for the ground or the wall
      actor.shape = through(to ? ["crouch", "leap", "leap", "cling"] : ["crouch", "leap", "tuck", "tuck", "reach", "land"], k);
      if (leap.left <= 0) {
        this.leap = null;
        this.place(leap.place, leap.to);
        if (leap.place.side || this.steps.length) {
          actor.posture = leap.place.side ? "cling" : "land";
          if (!leap.place.side) actor.nudge("stretch", -1.8);
          this.kick(3);
          this.events.onLand(false);
        } else this.touch(false);
        if (leap.done) this.pause(this.hurry ? 0.04 : leap.place.side ? 0.02 : 0.13, leap.done);
      }
    } else if ((this.state === "ground" || this.state === "crouch") && this.on) {
      if (!this.on.el.isConnected || this.on.el.getClientRects().length === 0) this.lost();
      else {
        if (this.walk) {
          const { to, gait, slide } = this.walk;
          const left = Math.abs(to - this.along) / this.scale;
          const rush = this.hurry ? (this.y < 0 || this.y > window.innerHeight + this.size ? 6 : 2) : 1;
          const last = !this.steps.length;
          let want = { sneak: 45, walk: 62, trot: 150, run: 360, climb: 170 }[gait] * rush;
          if (slide) {
            // faster and faster, and a brake at the foot
            want = Math.min(520 * rush, 60 + left * 5);
            this.pace += (want - this.pace) * Math.min(1, dt * 5);
            actor.gait = null;
            actor.posture = "slide";
            this.puff -= dt;
            if (this.puff < 0 && this.pace > 120) {
              this.puff = 0.045;
              this.kick(1);
            }
          } else if (gait === "climb") {
            actor.gait = "climb";
            this.pace = want * surge(actor.phase);
          } else {
            if (last) want = Math.min(want, 36 + left * 3.4);
            // on his feet first, then away; a turn is finished before he goes
            this.pace += (want * (1 - actor.turning * 0.85) - this.pace) * Math.min(1, dt * (want > this.pace ? 7 : 12));
            const braking = last && gait === "run" && left < 62;
            actor.gait = braking ? null : gait === "run" && this.pace < 190 ? "trot" : gait;
            if (braking) {
              actor.posture = "skid";
              this.puff -= dt;
              if (this.puff < 0) {
                this.puff = 0.05;
                this.kick(2, actor.dir * 60);
              }
            }
          }
          speed = Math.max(24, this.pace);
          const d = speed * this.scale * dt;
          if (left * this.scale <= d) {
            this.along = to;
            const { done } = this.walk;
            this.walk = null;
            if (last) {
              if (actor.posture !== "skid" && actor.posture !== "slide") actor.posture = "stand";
              actor.gait = null;
              this.pace = 0;
            }
            done?.();
          } else this.along += Math.sign(to - this.along) * d;
        } else if (this.state === "ground" && Math.abs(drift) > 24 && isLine(this.on.el)) {
          speed = Math.abs(drift) / this.scale;
          actor.dir = drift > 0 ? -1 : 1;
          actor.gait = speed < 110 ? "walk" : speed < 260 ? "trot" : "run";
          actor.posture = "stand";
          this.idle = 0;
          this.quiet = 0;
          // his legs have a top speed; past it the ground helps
          speed = Math.min(speed, 460);
        } else {
          actor.gait = null;
          this.pace *= 1 - Math.min(1, dt * 10);
        }
        if (this.on && (this.state as State) !== "fall") {
          [this.x, this.y] = this.point(this.on, this.along);
          this.lean += (this.leanOf(this.on) - this.lean) * Math.min(1, dt * 15);
          this.spin *= 1 - Math.min(1, dt * 12);
          actor.wind = { x: speed, y: 0 };
          if (this.state === "ground") this.live(dt, now);
        }
      }
    }

    // strolling along something that has left the window
    if (this.state === "ground" && this.walk && !this.steps.length && !this.hold && !this.gone && this.on?.side === 0 && (this.y < this.high() - 24 || this.y > this.low() + 24)) this.walk = null;
    // a long way round, all of it out of sight, is no way to keep up
    const out = this.y < HEADER || this.y > window.innerHeight + this.size * 0.5;
    this.unseen = out && this.steps.length ? this.unseen + dt : 0;
    if (this.unseen > 0.35) {
      this.unseen = 0;
      const { arrive } = this;
      const at = this.rest(this.boxes());
      if (at && !this.hold) this.turnUp(at, this.y < HEADER);
      else if (arrive) this.hurry = true;
    }

    actor.wag = Math.max(0, actor.wag - dt * 0.4);
    actor.step(dt, speed);
    this.paint();
    this.furnish();
  }

  private touch(hard: boolean) {
    this.actor.posture = "land";
    this.actor.nudge("stretch", hard ? -2.8 : -1.9);
    this.kick(hard ? 10 : 6);
    this.events.onLand(hard);
    this.idle = 0;
    this.next = 4 + Math.random() * 4;
    if (hard) {
      // dazed, then he shakes it off
      this.feel("worried", 1.1);
      this.pause(0.8, () => {
        this.actor.posture = "shake";
        this.pause(0.6, () => (this.actor.posture = "sit"));
      });
    }
  }

  /** On the ground with nothing asked of him. */
  private live(dt: number, now: number) {
    const { actor } = this;
    this.quiet += dt;
    if (this.moods && now > this.moods.until) this.moods = null;
    if (!this.pose && !this.walk) actor.face = this.moods?.face ?? this.resting;

    // what he looks at: the hand when it is near, else what he was shown
    const head = { x: this.x + 14 * this.scale * actor.dir, y: this.y - this.size * 0.6 };
    if (this.look && now > this.look.until) this.look = null;
    const p = this.pointer;
    const near = p && this.quiet < 6 && Math.hypot(p.x - head.x, p.y - head.y) < 520;
    const at = this.target ? this.centre(this.target) : this.look ?? (near ? p : null);
    actor.gaze = at && !this.walk ? { x: (at.x - head.x) / this.scale, y: (at.y - head.y) / this.scale } : null;

    if (this.walk || this.wait) return;
    if (this.act) {
      // left in the middle (picked up, called, sent somewhere), it is over
      const act = this.act;
      if (this.hold || this.pose || now - act.now > 0.25 || (act.t += dt) > ACTS[act.name].last) {
        this.act = null;
        actor.shape = null;
        actor.posture = "sit";
      } else {
        act.now = now;
        actor.shape = ACTS[act.name].at(act.t);
        actor.gaze = null;
        return;
      }
    }
    if (this.pose) {
      actor.posture = this.pose;
      if (this.target && !this.target.isConnected) this.relax();
      return;
    }
    if (!this.on) return;
    if (this.on.side) {
      // left on a wall: up it he goes
      const { el, side } = this.on;
      return this.climb(el, side, () => {});
    }
    if (this.keepUp(now)) return;
    // come to his place at its wrong end: to the part of it that is his, so he stands over nothing
    if (this.motion && !this.hold && !this.target && (this.on.el as HTMLElement).dataset?.fennecHome) {
      const [least, most] = [this.spot(this.on.el, 0), this.spot(this.on.el, 1)];
      const to = Math.max(least, Math.min(most, this.along));
      if (Math.abs(to - this.along) > 8) return this.walkTo(to, "trot");
    }
    this.idle += dt;
    if (this.hold) {
      if (this.idle > 0.5) actor.posture = "sit";
      return;
    }
    if (this.napping || this.quiet > 70) {
      actor.posture = "sleep";
      return;
    }
    if (actor.posture === "sleep") {
      actor.posture = "bow"; // a stretch on waking
      this.pause(0.9, () => (actor.posture = "sit"));
      return;
    }
    if (this.idle > 0.28 && (actor.posture === "land" || actor.posture === "skid" || actor.posture === "slide" || actor.posture === "crouch" || actor.posture === "cling")) actor.posture = "stand";
    if (this.idle > 1.6 && actor.posture !== "lie" && actor.posture !== "sit") actor.posture = "sit";
    this.next -= dt;
    if (this.next > 0 || !this.motion) return;
    this.next = 7 + Math.random() * 11;
    const { el } = this.on;
    // in the way of something? he moves over
    if (!this.clear(this.x, this.y - 2)) {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < 9; i++) {
        const to = this.spot(el, i / 8);
        if (this.clear(r.left + to, r.top - 2)) return this.walkTo(to, "trot");
      }
      const boxes = this.boxes();
      const at = this.rest(boxes);
      if (at && this.travel(at.box, at.x, boxes)) return;
    }
    const roll = this.homeOnly ? [0.1, 0.65, 0.68, 0.7, 0.8, 0.85, 0.95][Math.floor(Math.random() * 7)] : Math.random();
    if (roll < 0.3) this.walkTo(this.spot(el, Math.random()), Math.random() < 0.2 ? "trot" : "walk");
    else if (roll < 0.55) {
      // somewhere else on the page, by the ways it has
      const boxes = this.boxes();
      const home = this.home(boxes);
      const near = boxes.filter((b) => this.inView(b) && b.id !== this.idOf(el) && b.right - b.left > this.size).map((box) => ({ box, x: box.left + this.spot(this.known.get(box.id)!, Math.random()) })).filter(({ box, x }) => this.clear(x, box.top - 2));
      const pick = home && home.id !== this.idOf(el) && Math.random() < 0.6 ? { box: home, x: home.left + this.spot(this.known.get(home.id)!, Math.random()) } : near[Math.floor(Math.random() * near.length)];
      if (pick) this.travel(pick.box, pick.x, boxes);
    } else if (roll < 0.74) {
      const own: ActName[] = this.resting === "sleepy" ? ["yawn", "yawn", "stretch"] : ["scratch", "stretch", "groom", "sniff", "yawn"];
      this.perform(own[Math.floor(Math.random() * own.length)], now);
    } else if (roll < 0.82) actor.posture = actor.posture === "lie" ? "sit" : "lie";
    else if (roll < 0.9) {
      this.look = { x: this.x + (Math.random() - 0.5) * 900, y: this.y - Math.random() * 420, until: now + 1.8 };
      if (Math.sign(this.look.x - this.x) !== actor.dir) actor.dir = actor.dir === 1 ? -1 : 1;
    } else actor.wag = 0.8;
  }

  /**
   * The page scrolls and he keeps up with it on foot: when what he stands on is
   * leaving by the top he makes his way down to something lower, and up when it
   * leaves by the bottom.
   */
  private keepUp(now: number): boolean {
    if (this.homeOnly || now - this.checked < 0.12 || !this.on) return false;
    this.checked = now;
    const top = this.y;
    if (top >= this.high() && top <= this.low()) return false;
    const above = top < this.high();
    const boxes = this.boxes();
    const at = this.rest(boxes);
    if (!at) return false;
    // near enough to be seen going there, he goes; far behind, he turns up
    const far = above ? top < -this.size * 0.4 : top > window.innerHeight + this.size * 1.6;
    if (!far && this.travel(at.box, at.x, boxes, undefined, true)) return true;
    this.turnUp(at, above);
    return true;
  }

  /** Into the window from the side he was last seen: down from the top, or up a box from the bottom. */
  private turnUp(at: { box: Box; x: number }, above: boolean) {
    this.steps = [];
    this.walk = this.leap = this.after = this.corner = null;
    this.actor.shape = null;
    this.arrive = null;
    this.wait = 0;
    this.hurry = false;
    const el = this.known.get(at.box.id)!;
    if (above || at.box.line || at.box.bottom < window.innerHeight * 0.8) {
      return this.fresh({ el, side: 0 }, at.x - at.box.left);
    }
    // from under the window, up the side of the box
    const side: Side = at.x - at.box.left < (at.box.right - at.box.left) / 2 ? -1 : 1;
    this.place({ el, side }, Math.min(at.box.bottom, window.innerHeight + this.size) - at.box.top);
    this.lean = this.leanOf({ el, side });
    this.hurry = true;
    this.climb(el, side, () => {
      this.hurry = false;
      this.walkTo(at.x - el.getBoundingClientRect().left, "trot");
    });
  }

  /** The box he is on is being carried off: down onto the road, where he walks. */
  private keepToTheRoad() {
    if (this.state !== "ground" || !this.on || isLine(this.on.el)) return;
    const road = [...document.querySelectorAll("[data-fennec-home]")].find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > this.size && r.top > this.high() && r.top <= this.low();
    });
    if (!road) return;
    this.relax();
    this.steps = [];
    this.walk = this.arrive = null;
    this.hurry = true;
    this.jump({ el: road, side: 0 }, this.spot(road, 0.5), () => (this.hurry = false));
  }

  private centre(el: Element) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  private paint() {
    const { g, dpr, scale } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, BOX.w * scale, BOX.h * scale);
    const flying = this.flying || this.state === "air" || this.state === "corner";
    if (this.dust.length) {
      const dt = 1 / 60;
      this.dust = this.dust.filter((d) => (d.age += dt) < 0.5);
      for (const d of this.dust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.94;
        d.vy *= 0.94;
        const k = d.age / 0.5;
        g.globalAlpha = 0.34 * (1 - k);
        g.fillStyle = this.coat.muzzle;
        g.beginPath();
        g.arc(d.x - this.x + BOX.x * scale, d.y - this.y + BOX.y * scale, d.r * (1 + k * 1.6) * scale, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (!flying && Math.abs(this.lean) < 0.2) {
      g.fillStyle = "rgb(12 8 40 / 0.16)";
      g.beginPath();
      g.ellipse(BOX.x * scale, BOX.y * scale - 1, 27 * scale, 3 * scale, 0, 0, Math.PI * 2);
      g.fill();
    }
    this.actor.draw(g, BOX.x * scale, BOX.y * scale, scale, this.coat, flying ? 0.001 : 0, this.spin, this.lean);
    this.canvas.dataset.on = this.state === "ground" || this.state === "crouch" ? (this.on?.side ? "side" : "top") : "air";
    this.canvas.style.transform = `translate3d(${(this.x - BOX.x * scale).toFixed(1)}px, ${(this.y - BOX.y * scale).toFixed(1)}px, 0)`;
    this.hit.style.transform = `translate3d(${(this.x - this.size * 0.36).toFixed(1)}px, ${(this.y - this.size * 0.92).toFixed(1)}px, 0)`;
  }

  /** The ring round what he shows, and his words above him. */
  private furnish() {
    const { ring, bubble } = this;
    const t = this.target;
    const show = Boolean(t && this.pose && t.isConnected);
    ring.hidden = !show;
    if (show && t) {
      const r = t.getBoundingClientRect();
      ring.style.transform = `translate3d(${r.left - 5}px, ${r.top - 5}px, 0)`;
      ring.style.width = `${r.width + 10}px`;
      ring.style.height = `${r.height + 10}px`;
    }
    if (bubble.hidden) return;
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    const W = window.innerWidth;
    const above = this.y - this.size * 1.04 - h - 10;
    const fits = above > HEADER + 4;
    const left = Math.max(10, Math.min(W - w - 10, fits ? this.x - w * 0.5 : this.x + this.size * 0.5));
    const top = fits ? above : Math.max(HEADER + 6, Math.min(this.low() - h - 10, this.y - this.size * 0.9 - h * 0.3));
    bubble.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    bubble.style.setProperty("--tail", `${Math.max(18, Math.min(w - 18, this.x - left))}px`);
    bubble.dataset.beside = fits ? "" : "true";
  }
}
