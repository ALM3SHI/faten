import { create } from "zustand";
import { persist } from "zustand/middleware";

/** «on»: he keeps you company. «musts»: he comes only for what matters. «off»: never. */
export type CompanionMode = "on" | "musts" | "off";

interface CompanionState {
  mode: CompanionMode;
  /** The day he was thrown off the page or told to rest: that day he comes only for a must. */
  awayDay: string | null;
  /** When each hint was last said (lib/companion.ts). */
  said: Record<string, number>;
  /** Other scenes on the page that have him now (the climb, the route, a lone figure): there is one فطن. */
  busy: number;
  /** He has left his scene for a moment to say something: the scene draws itself without him. */
  visiting: boolean;
  /** A place on his ground to run to, as a part of its width (the day's sun); none, and he does as he likes. */
  follow: number | null;
  /** There is work on the page he is doing (components/chat/work-card.tsx). */
  working: boolean;
  /** What to show on the page the student is on the way to (data-fennec): a way was opened for them. */
  pointTo: string | null;
  setMode: (mode: CompanionMode) => void;
  sendAway: (day: string | null) => void;
  heard: (id: string) => void;
}

/** This device's preference and what he already said on it: nothing here is the student's data. */
export const useCompanion = create<CompanionState>()(
  persist(
    (set) => ({
      mode: "on",
      awayDay: null,
      said: {},
      busy: 0,
      visiting: false,
      follow: null,
      working: false,
      pointTo: null,
      setMode: (mode) => set({ mode, awayDay: null }),
      sendAway: (awayDay) => set({ awayDay }),
      heard: (id) => set((s) => ({ said: { ...s.said, [id]: Date.now() } })),
    }),
    { name: "faten-companion", partialize: ({ mode, awayDay, said }) => ({ mode, awayDay, said }) },
  ),
);

/** Take him for a scene of one's own; call the result to let him go. */
export function claimFennec(): () => void {
  useCompanion.setState((s) => ({ busy: s.busy + 1 }));
  return () => useCompanion.setState((s) => ({ busy: Math.max(0, s.busy - 1) }));
}

/** Take him for as long as a scene is on the screen. */
export function claimWhileSeen(el: Element): () => void {
  let free: (() => void) | null = null;
  const watch = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting && !free) free = claimFennec();
      else if (!e.isIntersecting && free) {
        free();
        free = null;
      }
    },
    { threshold: 0.25 },
  );
  watch.observe(el);
  return () => {
    watch.disconnect();
    free?.();
  };
}
