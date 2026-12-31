import { create } from "zustand";

/**
 * How فطن feels right now. One mood for the whole page: whatever happens (a
 * session finished, a question typed) is said once, and every فطن on the
 * screen shows it. Nothing here is saved.
 */
export type Mood = "neutral" | "listen" | "think" | "happy" | "proud" | "sleepy" | "worried";

interface FennecState {
  mood: Mood;
  /** A short line in his speech bubble, where there is one. */
  words: string;
  /** Show a mood; with `ms` it passes and he goes back to rest. */
  feel: (mood: Mood, opts?: { ms?: number; words?: string }) => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let busyUntil = 0;

export const useFennec = create<FennecState>((set) => ({
  mood: "neutral",
  words: "",
  feel: (mood, { ms, words = "" } = {}) => {
    // a passing reaction is not cut short by a resting mood
    if (!ms && Date.now() < busyUntil) return;
    clearTimeout(timer);
    busyUntil = ms ? Date.now() + ms : 0;
    set({ mood, words });
    if (ms) timer = setTimeout(() => set({ mood: "neutral", words: "" }), ms);
  },
}));

/** For code outside React (stores, helpers). */
export const feel: FennecState["feel"] = (mood, opts) => useFennec.getState().feel(mood, opts);
