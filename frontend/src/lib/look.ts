import { create } from "zustand";

/**
 * The site's look, chosen in the profile. A look changes everything drawn:
 * colours, the day's sky, the pattern, فطن himself. Light and dark still work
 * inside each one. Kept on this device; `app/layout.tsx` applies it before the
 * first paint.
 */
export const LOOKS = [
  { id: "faten", name: "فطن", text: "بنفسجي وسماوي، الأصل.", swatch: ["#4235D4", "#18C5DC", "#EEECFF"] },
  { id: "desert", name: "الصحراء", text: "رمل وكثبان ونقشة سدو.", swatch: ["#B4532A", "#E9A23B", "#F6E3BF"] },
] as const;
export type Look = (typeof LOOKS)[number]["id"];

export const LOOK_KEY = "uqu-look";

const current = (): Look => (typeof document !== "undefined" && document.documentElement.dataset.look === "desert" ? "desert" : "faten");

interface LookState {
  look: Look;
  /** Read what the boot script applied (after hydration). */
  sync: () => void;
  /** Switch, opening the new look as a circle from where the student pressed. */
  choose: (look: Look, from?: { x: number; y: number }) => void;
}

export const useLook = create<LookState>((set) => ({
  look: "faten",
  sync: () => set({ look: current() }),
  choose: (look, from) => {
    const apply = () => {
      if (look === "faten") delete document.documentElement.dataset.look;
      else document.documentElement.dataset.look = look;
      set({ look });
    };
    try {
      localStorage.setItem(LOOK_KEY, look);
    } catch {
      // private mode: the look lasts for this visit
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !from || !("startViewTransition" in document)) return apply();
    const { x, y } = from;
    const root = document.documentElement;
    root.dataset.lookChanging = "";
    const change = document.startViewTransition(apply);
    void change.ready.then(() =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(window.innerWidth, window.innerHeight)}px at ${x}px ${y}px)`] },
        { duration: 750, easing: "cubic-bezier(.4,0,.1,1)", pseudoElement: "::view-transition-new(root)" },
      ),
    ).catch(() => {});
    void change.finished.finally(() => delete root.dataset.lookChanging);
  },
}));
