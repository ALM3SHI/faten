import { ATLAS, ATLAS_SCALE, type PartName } from "@/lib/fennec-atlas";
import { GROUND, type Face, type LegName, type Pose } from "@/lib/fennec-rig";

/** Draws فطن from his parts. Positions are the rig's units, facing left, paws at (0, 0). */

const INV = 1 / ATLAS_SCALE;
const CENTRE = 220;

/** Where each leg hangs, the point it turns on, and how far down it bends. */
const LEGS: Record<LegName, { at: [number, number]; pin: [number, number]; knee: number; kneeX: number }> = {
  farFront: { at: [112, 116], pin: [55, 36], knee: 196, kneeX: 72 },
  farHind: { at: [338, 118], pin: [66, 46], knee: 204, kneeX: 108 },
  nearHind: { at: [368, 118], pin: [70, 44], knee: 206, kneeX: 100 },
  nearFront: { at: [150, 116], pin: [50, 38], knee: 200, kneeX: 68 },
};

export type Hold = Extract<PartName, "book" | "lantern" | "map" | "satchel" | "hourglass" | "telescope" | "flag" | "scroll">;

export class Puppet {
  constructor(
    private g: CanvasRenderingContext2D,
    private img: HTMLImageElement,
  ) {}

  private part(name: PartName) {
    const [x, y, w, h] = ATLAS[name];
    this.g.drawImage(this.img, x, y, w, h, 0, 0, w * INV, h * INV);
  }

  private hang(name: PartName, at: [number, number], pin: [number, number], angle = 0, scale = 1) {
    const { g } = this;
    g.save();
    g.translate(at[0], at[1]);
    g.rotate(angle);
    g.scale(scale, scale);
    g.translate(-pin[0], -pin[1]);
    this.part(name);
    g.restore();
  }

  private leg(name: LegName, [hip, knee]: [number, number]) {
    const { g } = this;
    const l = LEGS[name];
    const w = ATLAS[name][2] * INV;
    const h = ATLAS[name][3] * INV;
    g.save();
    g.translate(l.at[0], l.at[1]);
    g.rotate(hip);
    g.translate(-l.pin[0], -l.pin[1]);
    // the lower half turns on the knee; a round overlap hides the joint
    g.save();
    g.translate(l.kneeX, l.knee);
    g.rotate(knee);
    g.translate(-l.kneeX, -l.knee);
    g.beginPath();
    g.rect(-6, l.knee - 6, w + 12, h);
    g.arc(l.kneeX, l.knee, w * 0.24, 0, Math.PI * 2);
    g.clip();
    this.part(name);
    g.restore();
    g.beginPath();
    g.rect(-6, -6, w + 12, l.knee + 7);
    g.clip();
    this.part(name);
    g.restore();
  }

  private head(at: [number, number], face: Face, angle: number, ear: number, fold = 0) {
    const { g } = this;
    g.save();
    g.translate(at[0], at[1]);
    g.rotate(angle);
    g.scale(0.94, 0.94);
    g.translate(-168, -292);
    // the ears grow from behind the skull, spread like a fennec's
    this.hang("ear2", [112, 96], [98, 270], ear * 0.8 - 0.3 - fold * 0.5);
    this.hang("ear1", [214, 104], [104, 266], ear + fold + 0.2, 1.04);
    this.part(`face_${face}`);
    g.restore();
  }

  private begin(x: number, scale: number, flip: boolean, lift: number) {
    const { g } = this;
    g.save();
    g.translate(x, 0);
    g.scale(flip ? -scale : scale, scale);
    g.translate(-CENTRE, -GROUND + lift);
  }

  walking(x: number, scale: number, flip: boolean, pose: Pose, face: Face, hold?: Hold, lift = 0) {
    const { g } = this;
    this.begin(x, scale, flip, pose.y + lift);
    g.translate(CENTRE, 200);
    g.rotate(pose.pitch);
    g.translate(-CENTRE, -200);
    this.hang("tail", [416, 106], [20, 34], pose.tail);
    this.leg("farHind", pose.legs.farHind);
    this.leg("farFront", pose.legs.farFront);
    this.part("body");
    this.leg("nearHind", pose.legs.nearHind);
    this.leg("nearFront", pose.legs.nearFront);
    if (hold === "satchel") this.hang("satchel", [215, 60], [190, 10], pose.pitch * 2 - pose.head * 2, 0.72);
    this.head([66, 60 + pose.headY], face, pose.head, pose.ear);
    if (hold && hold !== "satchel") this.hang(hold, [-62, 6 + pose.headY], [ATLAS[hold][2] * INV * 0.5, 14], -pose.head * 1.6, 0.6);
    g.restore();
  }

  /** `t` seconds: he breathes, the tail tip lifts, the head turns towards what he watches. */
  sitting(x: number, scale: number, flip: boolean, t: number, face: Face, look: number, ear: number, hold?: Hold) {
    const { g } = this;
    this.begin(x, scale, flip, 0);
    const breath = Math.sin(t * 2) * 0.006;
    g.save();
    g.translate(210, GROUND);
    g.scale(1 - breath, 1 + breath);
    g.translate(-130, -358);
    this.part("sit");
    this.hang("sitTail", [262, 338], [300, 178], Math.max(0, Math.sin(t * 1.1)) * 0.06, 0.8);
    g.restore();
    this.head([148, 108 - breath * 300], face, look, ear);
    if (hold) this.hang(hold, [-20, GROUND - 4], [ATLAS[hold][2] * INV * 0.5, ATLAS[hold][3] * INV], 0, 0.78);
    g.restore();
  }

  sleeping(x: number, scale: number, flip: boolean, t: number) {
    const { g } = this;
    this.begin(x, scale, flip, 0);
    const breath = Math.sin(t * 1.4) * 0.014;
    g.translate(CENTRE, GROUND);
    g.scale(1, 1 + breath);
    g.translate(-222, -256);
    this.part("sleep");
    g.restore();
  }
}
