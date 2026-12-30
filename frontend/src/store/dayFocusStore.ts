import { create } from "zustand";

/** The hour the student pulled the sun to on «اليوم», or null for right now. */
export const useDayFocus = create<{ minute: number | null; pick: (minute: number | null) => void }>((set) => ({
  minute: null,
  pick: (minute) => set({ minute }),
}));
