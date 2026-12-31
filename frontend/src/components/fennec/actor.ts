/**
 * فطن alive: moves between poses on springs (so nothing snaps, and his ears and
 * tail arrive a little after the rest of him), blinks, breathes, looks at
 * things and turns round. Where he is and why belongs to whoever holds him.
 */
import { GAITS, JOINTS, POSES, stride, withFace, type Face, type GaitName, type Joint, type Pose, type PoseName } from "@/lib/fennec-pose";
import { drawFox, type Coat } from "@/components/fennec/draw";
import type { Mood } from "@/store/fennecStore";

export const FACE_OF: Record<Mood, Face> = { neutral: "calm", listen: "listen", think: "think", happy: "happy", proud: "proud", sleepy: "sleepy", worried: "worried" };

/** Stiffness and damping of each joint: ears bounce, the tail trails, the face is quick. */
const SPRING: Partial<Record<Joint, [number, number]>> = {
  earN: [210, 11], earF: [190, 10.5], spread: [200, 13], tail: [80, 10], curl: [70, 10], lid: [900, 55], low: [500, 40], pupil: [240, 24], gx: [260, 30], gy: [260, 30],
  brow: [320, 32], smile: [320, 32], open: [380, 34], yaw: [150, 21], nod: [170, 20], tilt: [130, 15], stretch: [420, 15], side: [9999, 200], spin: [9999, 200], lift: [9999, 200],
};
const PAWS = new Set<Joint>(["nfx", "nfy", "ffx", "ffy", "nhx", "nhy", "fhx", "fhy"]);

export class Actor {
  now: Pose = { ...POSES.stand };
  private speedOf = Object.fromEntries(JOINTS.map((j) => [j, 0])) as Pose;
  posture: PoseName = "stand";
  /** A pose worked out by whoever moves him (a leap, a haul over an edge); it stands before the posture. */
  shape: Pose | null = null;
  face: Face = "calm";
  gait: GaitName | null = null;
  /** 1 faces right. */
  dir: 1 | -1 = 1;
  private facing = 1;
  phase = 0;
  private walking = 0;
  /** What he looks at, from his head, in his own units. */
  gaze: { x: number; y: number } | null = null;
  /** How he is being flung about, units a second: his ears and tail feel it. */
  wind = { x: 0, y: 0 };
  wag = 0;
  /** His paws go exactly where the shape puts them: at work, on a key. */
  tight = false;
  /** Seconds he is still talking: his mouth goes with the words beside him. */
  talk = 0;
  /** Face the new way at once, the next time he turns. */
  turnNow = false;
  private t = Math.random() * 10;
  private blinkAt = 1.5;
  private flickAt = 4;
  private flick = 0;

  /** Straight into a pose: the first frame, and with reduced motion. */
  settle(posture = this.posture, face = this.face) {
    this.posture = posture;
    this.face = face;
    this.now = withFace(POSES[posture], face);
    this.facing = this.dir;
  }

  /** How far he is from facing the way he means to go: 0 there, 1 facing us. */
  get turning() {
    return Math.min(1, Math.abs(this.dir - this.facing));
  }

  /** Nothing in him moves but his breath: few drawings are enough. */
  get calm() {
    return !this.gait && !this.shape && !this.flick && this.talk <= 0 && this.wag <= 0.01 && this.blinkAt > 0.35 && this.flickAt > 0.35 && this.turning === 0 && JOINTS.every((j) => Math.abs(this.speedOf[j]) < 0.12);
  }

  blink() {
    this.blinkAt = 0.14;
  }

  /** `speed`: how fast the ground goes by under him, units a second. */
  step(dt: number, speed = 0) {
    this.t += dt;
    const g = this.gait ? GAITS[this.gait] : null;
    if (g) this.phase += (Math.abs(speed) * dt) / g.length;
    this.walking += ((g ? 1 : 0) - this.walking) * Math.min(1, dt * (g ? 14 : 9));
    const goal = withFace(this.shape ?? (this.gait ? stride(this.phase, this.gait) : POSES[this.posture]), this.face);

    // turning round (draw.ts, `side`): through facing us, on light feet
    if (this.turnNow && this.dir !== Math.sign(this.facing)) {
      this.facing = this.dir;
      this.turnNow = false;
    }
    const before = this.facing;
    this.facing += Math.max(-dt * 8.5, Math.min(dt * 8.5, this.dir - this.facing));
    if (before !== this.dir && !g && !this.shape) goal.stretch += 0.05 * (1 - Math.abs(this.facing));

    const asleep = this.posture === "sleep" && !g;
    if (this.gaze && !asleep) {
      const x = this.gaze.x * this.dir;
      const { y } = this.gaze;
      const far = Math.hypot(x, y) || 1;
      const near = Math.min(1, far / 60);
      goal.gx = (x / far) * near;
      goal.gy = (y / far) * near;
      goal.yaw += Math.max(-1.15 - goal.yaw * 0.5, Math.min(0.5, (x / far) * near * 0.75 - 0.18));
      goal.nod += Math.max(-0.22, Math.min(0.3, (y / far) * near * 0.3));
    }
    this.blinkAt -= dt;
    if (!asleep) {
      if (this.blinkAt < 0.12) goal.lid = 0;
      if (this.blinkAt < 0) this.blinkAt = Math.random() < 0.16 ? 0.26 : 2 + Math.random() * 3.6;
    }
    this.flickAt -= dt;
    if (this.flickAt < 0) {
      this.flickAt = 3 + Math.random() * 6;
      this.flick = Math.random() < 0.5 ? 1 : -1;
    }
    if (this.flick) {
      goal[this.flick > 0 ? "earN" : "earF"] += 0.55;
      if (this.flickAt < 8.9 && Math.random() < dt * 9) this.flick = 0;
    }
    // the air: running or falling lays his ears back, or lifts them
    const pull = Math.max(-0.5, Math.min(0.9, (Math.abs(this.wind.x) * 0.0016 - this.wind.y * 0.0013) as number));
    goal.earN += pull;
    goal.earF += pull * 0.9;
    goal.tail += Math.max(-0.9, Math.min(0.9, this.wind.y * 0.0018));
    if (this.wag > 0.01) {
      goal.tail += Math.sin(this.t * 15) * 0.32 * this.wag;
      goal.curl += Math.sin(this.t * 15 - 1) * 0.12 * this.wag;
    }

    if (this.talk > 0 && !asleep) {
      this.talk -= dt;
      goal.open = Math.max(0.05, Math.abs(Math.sin(this.t * 9.5)) * (0.35 + 0.3 * Math.sin(this.t * 3.1)));
      goal.smile = Math.max(goal.smile, 0.4);
      goal.nod += Math.sin(this.t * 4.7) * 0.025;
    }

    for (const j of JOINTS) {
      if (this.tight && this.shape && PAWS.has(j)) {
        this.now[j] += (goal[j] - this.now[j]) * Math.min(1, dt * 34);
        this.speedOf[j] = 0;
        continue;
      }
      if (PAWS.has(j) && this.walking > 0.25 && g) {
        // feet on the ground are where the walk says, not near it
        this.now[j] += (goal[j] - this.now[j]) * Math.min(1, this.walking * dt * 60);
        this.speedOf[j] = 0;
        continue;
      }
      const [k, c] = SPRING[j] ?? (PAWS.has(j) ? [300, 30] : [190, 23]);
      // small steps: stiff springs on a slow frame would fly apart
      const n = Math.ceil(dt / 0.008);
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.speedOf[j] += ((goal[j] - this.now[j]) * k - this.speedOf[j] * c) * h;
        this.now[j] += this.speedOf[j] * h;
      }
    }
  }

  /** A push the springs answer: a landing, a hop. */
  nudge(joint: Joint, speed: number) {
    this.speedOf[joint] += speed;
  }

  draw(g: CanvasRenderingContext2D, x: number, y: number, scale: number, coat: Coat, lift = 0, spin = 0, lean = 0) {
    g.save();
    g.translate(x, y);
    // on the side of a box: the whole of him turns about his feet
    if (lean) g.rotate(lean);
    const f = Math.sign(this.facing) || this.dir;
    g.scale(scale * f, scale);
    const p = this.now;
    p.side = Math.sin((Math.min(1, Math.abs(this.facing)) * Math.PI) / 2);
    p.lift = lift;
    p.spin = spin * f;
    drawFox(g, p, coat, this.t);
    g.restore();
  }
}
