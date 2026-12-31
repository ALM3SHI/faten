import { create } from "zustand";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

const DEFAULT_DURATION_MS = 3000;

interface ToastStore {
  toasts: ToastItem[];
  /** True once any toast was shown (keeps the list mounted for exit animations). */
  shown: boolean;
  push: (message: string, variant: ToastVariant, durationMs?: number) => void;
  remove: (id: string) => void;
}

let nextId = 0;

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  shown: false,
  push: (message, variant, durationMs = DEFAULT_DURATION_MS) => {
    const id = `toast-${++nextId}`;
    set((state) => ({
      // what failed has now worked: its error is over
      toasts: [...state.toasts.filter((t) => variant !== "success" || t.variant !== "error"), { id, message, variant }],
      shown: true,
    }));
    window.setTimeout(() => get().remove(id), durationMs);
  },
  remove: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

/** Imperative toast API — safe to call from any client component. */
export const toast = {
  success: (message: string) => useToastStore.getState().push(message, "success"),
  error: (message: string) => useToastStore.getState().push(message, "error"),
  warning: (message: string) => useToastStore.getState().push(message, "warning"),
  info: (message: string) => useToastStore.getState().push(message, "info"),
};
