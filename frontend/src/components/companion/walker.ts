/**
 * Where فطن is on the screen, and how he gets about: he walks along edges
 * (the bottom of the window, a page's painting, the top of a card), leaps
 * between them, points at things, and can be picked up and thrown. It knows
 * nothing about the student: companion.tsx tells him what to do.
 */
import { Actor } from "@/components/fennec/actor";
import { coatOf, type Coat } from "@/components/fennec/draw";
import type { Face, GaitName, PoseName } from "@/lib/fennec-pose";

const GRAVITY = 2600;
const HEADER = 64;
/** The canvas, in his units: room to turn over in the air. */
const BOX = { w: 210, h: 210, x: 105, y: 160 };

/** An edge he can stand on; no element is the bottom of the window. */
export interface Edge {
  el: Element | null;
  /** Its top, or the ground inside its bottom. */
  side: "top" | "inside";
  /** The part of it he keeps to. */
  from: number;
  to: number;
}
const FLOOR: Edge = { el: null, side: "top", from: 0.03, to: 0.42 };

export interface WalkerEvents {
  /** Thrown off the page. */
  onGone: () => void;
  onLand: (hard: boolean) => void;
}

type State = "away" | "ground" | "crouch" | "air" | "held" | "thrown";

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
  private edge: Edge = FLOOR;
  /** Along the edge, from its element's left. */
  private along = 0;
  private walk: { to: number; gait: GaitName; done?: () => void } | null = null;
  private leap: { edge: Edge; to: number; left: number; done?: () => void } | null = null;
  private wait = 0;
  private after: (() => void) | null = null;
  private grip: { dx: number; dy: number; id: number; moved: boolean; sx: number; sy: number } | null = null;
  private pointer: { x: number; y: number; vx: number; vy: number; t: number } | null = null;
  private strokes = 0;
  private strokeWay = 0;
  private idle = 0;
  private quiet = 0;
  private next = 6;
  private look: { x: number; y: number; until: number } | null = null;
  private moods: { face: Face; until: number } | null = null;
  private pose: PoseName | null = null;
  private target: Element | null = null;
  private off: (() => void)[] = [];
  resting: Face = "calm";
  napping = false;
  /** Holding still for a bubble or a menu. */
  hold = false;
  chase: (() => number | null) | null = null;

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
    on("scroll", () => (this.quiet = 0));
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
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      const still = this.state === "ground" && !this.walk && !this.wait;
      if (document.hidden || (still && now - this.last < 30)) return;
      const dt = Math.min(0.045, (now - (this.last || now)) / 1000);
      this.last = now;
      this.step(dt, now / 1000);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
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

  // ── ground ─────────────────────────────────────────────────────────
  private floorY() {
    const nav = document.querySelector("[data-bottom-nav]")?.getBoundingClientRect();
    return nav && nav.height && nav.top < window.innerHeight ? nav.top : window.innerHeight;
  }

  /** The window's own strip: clear of the sidebar. */
  private span(edge: Edge): { left: number; width: number; y: number } {
    if (!edge.el) {
      const side = document.documentElement.hasAttribute("data-app-sidebar") && window.innerWidth >= 1024 ? 240 : 0;
      return { left: 0, width: window.innerWidth - side, y: this.floorY() };
    }
    const r = edge.el.getBoundingClientRect();
    return { left: r.left, width: r.width, y: edge.side === "top" ? r.top : r.bottom - (Number((edge.el as HTMLElement).dataset?.ground) || 0) };
  }

  private spot(edge: Edge, k: number) {
    const s = this.span(edge);
    // all of him on it, however narrow it is
    const half = Math.min(s.width / 2, this.size * 0.5);
    return Math.max(half, Math.min(s.width - half, s.width * (edge.from + (edge.to - edge.from) * k)));
  }

  private inView(edge: Edge) {
    if (!edge.el) return true;
    if (!edge.el.isConnected) return false;
    const { y, width } = this.span(edge);
    return width > 0 && y > HEADER + this.size * 0.85 && y <= this.floorY() + 2;
  }

  /** The page's own place for him, when it is on the screen. */
  home(): Edge {
    for (const el of document.querySelectorAll<HTMLElement>("[data-fennec-home]")) {
      const edge: Edge = { el, side: el.dataset.fennecHome === "top" ? "top" : "inside", from: Number(el.dataset.from ?? 0.1), to: Number(el.dataset.to ?? 0.9) };
      if (this.inView(edge)) return edge;
    }
    return FLOOR;
  }

  /** The tops of the cards on the screen. */
  private shelves(): Edge[] {
    const out: Edge[] = [];
    for (const el of document.querySelectorAll("main .rounded-card, main .rounded-dialog")) {
      const r = el.getBoundingClientRect();
      if (r.width > 170 && r.top > HEADER + this.size && r.top < this.floorY() - 30) out.push({ el, side: "top", from: 0.06, to: 0.94 });
    }
    return out;
  }

  /** Nothing there to press or read. */
  private clear(x: number, y: number) {
    const s = this.size;
    for (const [dx, dy] of [[-0.3, 0.12], [0.3, 0.12], [0, 0.3], [-0.12, 0.6], [0.2, 0.6]]) {
      for (const el of document.elementsFromPoint(x + dx * s, y - dy * s)) {
        if (el === this.canvas || this.hit.parentElement?.contains(el)) continue;
        if (el.closest("a,button,input,select,textarea,label,[role=button],[role=tab]") && !el.matches("[type=range]")) return false;
        if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) return false;
        break;
      }
    }
    return true;
  }

  // ── orders ─────────────────────────────────────────────────────────
  get here() {
    return this.state !== "away";
  }
  get flying() {
    return this.state === "held" || this.state === "thrown";
  }

  /** Come in from the side, or appear when nothing may move. */
  enter(done?: () => void) {
    const edge = this.home();
    if (this.state !== "away") return done?.();
    this.canvas.hidden = this.hit.hidden = false;
    this.spin = 0;
    if (!this.motion) {
      this.place(edge, this.spot(edge, 0.5));
      return done?.();
    }
    this.place(edge, -this.size * 0.6);
    this.actor.dir = 1;
    this.go(edge, this.spot(edge, 0.45 + Math.random() * 0.2), done, "trot");
  }

  /** Walk off to the side he is nearer to. */
  leave(done?: () => void) {
    this.target = null;
    this.pose = null;
    this.hold = false;
    const end = () => {
      this.vanish();
      done?.();
    };
    if (!this.motion || this.state !== "ground") return end();
    const { left } = this.span(this.edge);
    this.walkTo(-left - this.size, "trot", end);
  }

  vanish() {
    this.state = "away";
    this.walk = this.leap = null;
    this.canvas.hidden = this.hit.hidden = this.ring.hidden = true;
    this.x = -200;
  }

  private place(edge: Edge, along: number) {
    this.edge = edge;
    this.along = along;
    this.state = "ground";
    this.actor.gait = null;
    this.vx = this.vy = this.spin = 0;
    const s = this.span(edge);
    this.x = s.left + along;
    this.y = s.y;
  }

  private walkTo(to: number, gait: GaitName, done?: () => void) {
    this.pose = null;
    if (Math.abs(to - this.along) < 6) {
      this.walk = null;
      return done?.();
    }
    this.walk = { to, gait, done };
    this.actor.dir = to > this.along ? 1 : -1;
    this.idle = 0;
  }

  /** Get to a place on an edge, on foot and by a leap where the edges part. */
  go(edge: Edge, to: number, done?: () => void, gait: GaitName = "trot") {
    if (this.state === "away") return;
    if (!this.motion) {
      this.place(edge, to);
      return done?.();
    }
    if (edge.el === this.edge.el && edge.side === this.edge.side) return this.walkTo(to, Math.abs(to - this.along) > 260 ? "run" : gait, done);
    const target = this.span(edge);
    const mine = this.span(this.edge);
    const dx = target.left + to - this.x;
    const reach = 150 + Math.min(240, Math.abs(target.y - this.y) * 0.5);
    const jump = () => {
      this.walk = null;
      this.state = "crouch";
      this.actor.gait = null;
      this.actor.posture = "crouch";
      if (Math.abs(target.left + to - this.x) > 8) this.actor.dir = target.left + to > this.x ? 1 : -1;
      this.pause(0.17, () => {
        const far = Math.hypot(target.left + to - this.x, target.y - this.y);
        this.state = "air";
        this.actor.posture = "leap";
        this.actor.nudge("stretch", 1.6);
        this.leap = { edge, to, left: Math.min(0.95, 0.42 + far / 1700), done };
      });
    };
    if (Math.abs(dx) <= reach) return jump();
    const near = Math.max(8, Math.min(mine.width - 8, this.along + dx - Math.sign(dx) * reach * 0.8));
    this.walkTo(near, Math.abs(near - this.along) > 220 ? "run" : "trot", jump);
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

  /** Stand where he hides least, near an element, and show it. `done` when he is there. */
  show(el: Element, done: () => void) {
    this.hold = true;
    this.quiet = 0;
    const r = el.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    const options: { edge: Edge; to: number; cost: number; down: boolean }[] = [];
    const add = (edge: Edge, to: number, down: boolean, extra: number) => {
      const s = this.span(edge);
      const x = s.left + to;
      if (to < 20 || to > s.width - 12 || x < 30 || x > window.innerWidth - 30) return;
      options.push({ edge, to, down, cost: this.covers(x, s.y, el) + extra });
    };
    if (r.top > HEADER + this.size * 1.1 && r.top < this.floorY()) {
      const on: Edge = { el, side: "top", from: 0, to: 1 };
      for (const k of r.width > this.size * 2.4 ? [0.12, 0.3, 0.5, 0.7, 0.88] : [0.5]) add(on, r.width * k, true, 0);
    }
    const home = this.home();
    for (const edge of home.el ? [home, FLOOR] : [FLOOR]) {
      const s = this.span(edge);
      if (s.y < r.top - 10) continue; // from above he cannot show it
      // on the page's own ground he belongs, near or far
      if (edge.el) for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) add(edge, s.width * k, false, 1 + Math.abs(s.left + s.width * k - mid) / 500);
      for (const side of [-1, 1]) for (const far of [0.75, 1.5, 2.6]) add(edge, mid + side * (r.width / 2 + this.size * far) - s.left, false, (edge.el ? 1.5 : 3.5) + far * 0.8 + Math.abs(s.y - r.bottom) / 260);
    }
    const best = options.sort((a, b) => a.cost - b.cost)[0] ?? { edge: FLOOR, to: this.spot(FLOOR, 0.5), down: false };
    this.go(best.edge, best.to, () => {
      this.actor.dir = mid >= this.x ? 1 : -1;
      this.target = el;
      this.pose = best.down ? "pointDown" : "point";
      this.look = null;
      done();
    });
  }

  /** To say something about nothing on this page: where he and his words hide least. */
  settle(done: () => void) {
    this.hold = true;
    this.pose = null;
    this.quiet = 0;
    const home = this.home();
    const nothing = document.createElement("i");
    const spots = (home.el ? [home, FLOOR] : [FLOOR]).flatMap((edge) =>
      [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map((k) => {
        const s = this.span(edge);
        const to = Math.max(this.size * 0.5, Math.min(s.width - this.size * 0.5, s.width * k));
        return { edge, to, cost: this.covers(s.left + to, s.y, nothing) + (edge.el ? 0 : 2) + Math.abs(s.left + to - this.x) / 700 };
      }),
    );
    const best = spots.sort((a, b) => a.cost - b.cost)[0];
    this.go(best.edge, best.to, done);
  }

  /** Done showing: back to his own business. */
  relax() {
    this.target = null;
    this.pose = null;
    this.hold = false;
    this.next = 1.2;
  }

  feel(face: Face, seconds = 1.8) {
    this.moods = { face, until: performance.now() / 1000 + seconds };
    this.quiet = 0;
    if (face === "proud") this.hop();
  }

  hop() {
    if (this.state !== "ground" || this.walk || !this.motion) return;
    this.state = "air";
    this.actor.posture = "leap";
    this.actor.nudge("stretch", 2);
    this.leap = { edge: this.edge, to: this.along, left: 0.44 };
  }

  say(pose: PoseName | null) {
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
        this.walk = this.leap = this.after = null;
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
    const out = (e.clientX > W * 0.88 && this.vx > 120) || (e.clientX < W * 0.12 && this.vx < -120);
    this.flung = Math.abs(this.vx) > 950 || out;
    if (out) this.vx = Math.sign(this.vx) * Math.max(700, Math.abs(this.vx));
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
    const under = [this.home(), ...this.shelves(), FLOOR].map((edge) => ({ edge, s: this.span(edge) })).filter(({ s }) => this.x > s.left && this.x < s.left + s.width && s.y >= this.y - 4);
    const best = under.sort((a, b) => a.s.y - b.s.y)[0] ?? { edge: FLOOR, s: this.span(FLOOR) };
    this.place(best.edge, Math.max(10, Math.min(best.s.width - 10, this.x - best.s.left)));
  }

  // ── every frame ────────────────────────────────────────────────────
  private step(dt: number, now: number) {
    if (this.state === "away") return;
    const { actor } = this;
    let speed = 0;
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
    } else if (this.state === "thrown") {
      this.vy += GRAVITY * dt;
      const before = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.spin += this.spinSpeed * dt;
      actor.wind = { x: this.vx / this.scale, y: this.vy / this.scale };
      actor.face = "surprised";
      const right = this.span(FLOOR).width;
      const gentle = Math.abs(this.vx) < 420 && Math.abs(this.spin % (Math.PI * 2)) < 0.9;
      for (const edge of gentle ? [this.home(), ...this.shelves(), FLOOR] : [FLOOR]) {
        const s = this.span(edge);
        if (this.vy > 0 && before <= s.y + 1 && this.y >= s.y && this.x > s.left && this.x < s.left + s.width) {
          this.y = s.y;
          if (gentle || (Math.abs(this.vy) < 420 && Math.abs(this.vx) < 420)) {
            const hard = !gentle;
            this.place(edge, this.x - s.left);
            this.touch(hard);
          } else {
            this.vy *= -0.42;
            this.vx *= this.flung ? 0.97 : 0.66;
            this.spinSpeed = this.vx * 0.009;
            actor.nudge("stretch", -2.4);
          }
          break;
        }
      }
      if (this.state === "thrown") {
        const out = this.x < 0 || this.x > right;
        if (out && !this.flung) {
          this.x = Math.max(1, Math.min(right - 1, this.x));
          this.vx *= -0.5;
          this.spinSpeed *= -0.6;
        } else if (this.x < -this.size || this.x > window.innerWidth + this.size) {
          this.vanish();
          this.events.onGone();
          return;
        }
      }
    } else if (this.state === "air" && this.leap) {
      // aimed anew every frame, so a page that scrolls does not leave him in the air
      const { leap } = this;
      const s = this.span(leap.edge);
      leap.left -= dt;
      const left = Math.max(0.001, leap.left);
      this.vx = (s.left + leap.to - this.x) / left;
      this.vy = (s.y - this.y) / left - (GRAVITY * left) / 2;
      this.x += this.vx * Math.min(dt, left);
      this.y += this.vy * dt + (GRAVITY * dt * dt) / 2;
      actor.wind = { x: this.vx / this.scale, y: this.vy / this.scale };
      this.spin = Math.max(-0.5, Math.min(0.5, (Math.abs(this.vx) > 30 ? this.vy : 0) * 0.0004)) * actor.dir;
      if (this.vy > 200) actor.posture = "crouch";
      if (leap.left <= 0) {
        this.leap = null;
        this.place(leap.edge, leap.to);
        this.touch(false);
        if (leap.done) this.pause(0.2, leap.done);
      }
    } else if (this.state === "ground" || this.state === "crouch") {
      const s = this.span(this.edge);
      if (this.walk) {
        const { to, gait } = this.walk;
        const pace = { sneak: 45, walk: 62, trot: 135, run: 330 }[gait];
        const left = Math.abs(to - this.along);
        speed = Math.min(pace, 40 + left * 3.2);
        actor.gait = gait === "run" && left < 90 ? "trot" : gait;
        const d = speed * this.scale * dt;
        if (left <= d) {
          this.along = to;
          const { done } = this.walk;
          this.walk = null;
          actor.gait = null;
          actor.posture = "stand";
          done?.();
        } else this.along += Math.sign(to - this.along) * d;
      } else actor.gait = null;
      this.x = s.left + this.along;
      this.y = s.y;
      this.spin *= 1 - Math.min(1, dt * 12);
      actor.wind = { x: speed, y: 0 };
      if (this.state === "ground") this.live(dt, now);
    }

    actor.wag = Math.max(0, actor.wag - dt * 0.4);
    actor.step(dt, speed);
    this.paint();
    this.furnish();
  }

  private touch(hard: boolean) {
    this.actor.posture = "land";
    this.actor.nudge("stretch", hard ? -2.6 : -1.5);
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
    if (this.pose) {
      actor.posture = this.pose;
      if (this.target && !this.target.isConnected) this.relax();
      return;
    }
    // the edge he was on has gone: scrolled away, or the page changed
    if (!this.inView(this.edge)) {
      const edge = this.home();
      const s = this.span(edge);
      if (this.y < -this.size || this.y > window.innerHeight + this.size * 1.5) {
        // out of sight: come in again from the side
        this.place(edge, -s.left - this.size * 0.6);
      }
      return this.go(edge, this.spot(edge, 0.2 + Math.random() * 0.5));
    }
    const wanted = this.chase?.() ?? null;
    if (wanted !== null && this.edge.el) {
      const s = this.span(this.edge);
      const to = Math.max(this.size * 0.4, Math.min(s.width - this.size * 0.4, wanted * s.width));
      if (Math.abs(to - this.along) > 26) return this.walkTo(to, Math.abs(to - this.along) > 130 ? "run" : "trot");
      actor.posture = "sit";
      return;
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
    if (this.idle > 1.6 && actor.posture !== "lie" && actor.posture !== "sit") actor.posture = "sit";
    this.next -= dt;
    if (this.next > 0 || !this.motion) return;
    this.next = 7 + Math.random() * 11;
    // in the way of something? he moves over
    if (!this.edge.el && !this.clear(this.x, this.y)) {
      for (let i = 0; i < 12; i++) {
        const to = this.spot(this.edge, i / 11);
        if (this.clear(to, this.y)) return this.walkTo(to, "trot");
      }
    }
    const home = this.home();
    if (home.el !== this.edge.el && Math.random() < 0.5) return this.go(home, this.spot(home, Math.random()));
    const roll = Math.random();
    if (roll < 0.34) this.walkTo(this.spot(this.edge, Math.random()), Math.random() < 0.2 ? "trot" : "walk");
    else if (roll < 0.5 && window.innerWidth >= 768) {
      const s = this.shelves().map((edge) => ({ edge, k: 0.1 + Math.random() * 0.8 })).filter(({ edge, k }) => { const r = this.span(edge); return Math.abs(r.left + r.width * k - this.x) < 700 && this.clear(r.left + r.width * k, r.y - 3); });
      const pick = s[Math.floor(Math.random() * s.length)];
      if (pick) this.go(pick.edge, this.span(pick.edge).width * pick.k);
    } else if (roll < 0.62) {
      actor.posture = "bow";
      this.pause(1.1, () => (actor.posture = "sit"));
    } else if (roll < 0.78) actor.posture = actor.posture === "lie" ? "sit" : "lie";
    else if (roll < 0.9) {
      this.look = { x: this.x + (Math.random() - 0.5) * 900, y: this.y - Math.random() * 420, until: now + 1.8 };
      if (Math.sign(this.look.x - this.x) !== actor.dir) actor.dir = actor.dir === 1 ? -1 : 1;
    } else actor.wag = 0.8;
  }

  private centre(el: Element) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  private paint() {
    const { g, dpr, scale } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, BOX.w * scale, BOX.h * scale);
    const flying = this.state === "held" || this.state === "thrown" || this.state === "air";
    if (!flying) {
      g.fillStyle = "rgb(12 8 40 / 0.16)";
      g.beginPath();
      g.ellipse(BOX.x * scale, BOX.y * scale - 1, 27 * scale, 3 * scale, 0, 0, Math.PI * 2);
      g.fill();
    }
    this.actor.draw(g, BOX.x * scale, BOX.y * scale, scale, this.coat, flying ? 0.001 : 0, this.spin);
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
    const top = fits ? above : Math.max(HEADER + 6, Math.min(this.floorY() - h - 10, this.y - this.size * 0.9 - h * 0.3));
    bubble.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    bubble.style.setProperty("--tail", `${Math.max(18, Math.min(w - 18, this.x - left))}px`);
    bubble.dataset.beside = fits ? "" : "true";
  }
}
