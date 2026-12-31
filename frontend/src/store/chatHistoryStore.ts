/**
 * Chat History Store
 * ────────────────────────────────────────────────────────────────
 * Local, persisted store for past chat threads. Lives in the
 * browser only — the backend also persists messages to Firestore
 * for audit, but this store powers the sidebar UX (instant load,
 * works offline, no extra round-trip).
 *
 *   threads      → list of past conversations, newest first
 *   activeId     → which thread the chat page is currently editing
 *                   (null = unsaved draft, will materialize on first
 *                   message exchange)
 *
 * Persistence: Zustand `persist` middleware → localStorage key
 * `uqu_chat_history_v1`. Messages with Date timestamps are
 * serialized as ISO strings and rehydrated back to Date.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { markSent, markUnsent } from "@/lib/unsent-chats";
import type { ChatMessage } from "./workspaceStore";

export interface ChatThread {
  id: string;
  title: string;             // derived from first user message; user-editable
  preview: string;           // last message snippet for the sidebar
  createdAt: string;         // ISO
  updatedAt: string;         // ISO
  messages: ChatMessage[];
  /** Backend conversation id so the server can keep its own log in sync. */
  conversationId: string | null;
}

interface ChatHistoryState {
  /** Firebase UID that owns this persisted snapshot; null = untrusted legacy cache. */
  ownerUid: string | null;
  threads: ChatThread[];
  activeId: string | null;
  hasHydrated: boolean;

  /** Persist the current message list under the active thread (creating one if needed). */
  saveActiveThread: (
    messages: ChatMessage[],
    conversationId: string | null,
    /** Another thread than the open one: an answer that came after the student moved on. `null` is a new one. */
    into?: string | null,
  ) => string;

  /** Switch to a saved thread and return its message list (or null if missing). */
  loadThread: (id: string) => ChatThread | null;

  startNewThread: () => void;
  deleteThread: (id: string) => void;
  clearAll: () => void;
}

const TITLE_MAX = 60;
const PREVIEW_MAX = 120;

function deriveTitle(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser) return "محادثة جديدة";
  const t = firstUser.content.trim().replace(/\s+/g, " ");
  return t.length > TITLE_MAX ? t.slice(0, TITLE_MAX - 1) + "…" : t || "محادثة جديدة";
}

function derivePreview(messages: ChatMessage[]): string {
  const last = messages[messages.length - 1];
  if (!last) return "";
  const t = last.content.replace(/[*_`#>|]+/g, "").trim().replace(/\s+/g, " ");
  return t.length > PREVIEW_MAX ? t.slice(0, PREVIEW_MAX - 1) + "…" : t;
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  return `thread_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const KEPT_HERE = 40;
/** A device with no room left keeps what it had: an answer that came is not an error because it was not stored. */
const roomy = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch (err) {
      console.warn("[chat] not stored on this device:", err);
    }
  },
  removeItem: (k: string) => localStorage.removeItem(k),
};

export const useChatHistoryStore = create<ChatHistoryState>()(
  persist(
    (set, get) => ({
      ownerUid: null,
      threads: [],
      activeId: null,
      hasHydrated: false,

      saveActiveThread: (messages, conversationId, into) => {
        // Don't persist a thread that has no actual exchange yet.
        const exchange = messages.some((m) => m.role === "user");
        if (!exchange) return get().activeId ?? "";

        const id = (into === undefined ? get().activeId : into) ?? newId();
        const now = nowIso();
        markUnsent(id); // until the account has it (lib/firebase/sync.ts)
        const existing = get().threads.find((t) => t.id === id);
        const title = existing?.title || deriveTitle(messages);
        const preview = derivePreview(messages);
        const createdAt = existing?.createdAt ?? now;

        const updated: ChatThread = {
          id,
          title,
          preview,
          createdAt,
          updatedAt: now,
          messages,
          conversationId,
        };

        set((s) => {
          const others = s.threads.filter((t) => t.id !== id);
          return {
            threads: [updated, ...others], // newest first
            activeId: into === undefined ? id : s.activeId,
          };
        });
        return id;
      },

      loadThread: (id) => {
        const found = get().threads.find((t) => t.id === id) ?? null;
        if (found) {
          set({ activeId: id });
        }
        return found;
      },

      startNewThread: () => {
        set({ activeId: null });
      },

      deleteThread: (id) => {
        markSent(id);
        set((s) => ({
          threads: s.threads.filter((t) => t.id !== id),
          activeId: s.activeId === id ? null : s.activeId,
        }));
      },

      clearAll: () => {
        for (const t of get().threads) markSent(t.id);
        set({ ownerUid: null, threads: [], activeId: null });
      },
    }),
    {
      name: "uqu_chat_history_v1",
      storage: createJSONStorage(() => roomy),
      partialize: (s) => ({
        ownerUid: s.ownerUid,
        // the account has them all; the device keeps the latest
        threads: s.threads.slice(0, KEPT_HERE),
        // not which one is open: its messages are not on the screen after a reload,
        // and the next question would be saved over it
      }),
      // Date objects don't survive JSON round-trips — restore them.
      onRehydrateStorage: () => (state, error) => {
        if (error || !state) return;
        useChatHistoryStore.setState({
          activeId: null, // older versions saved it
          threads: state.threads.map((t) => ({
            ...t,
            messages: t.messages.map((m) => ({
              ...m,
              timestamp:
                m.timestamp instanceof Date
                  ? m.timestamp
                  : new Date(m.timestamp as unknown as string),
            })),
          })),
          hasHydrated: true,
        });
      },
    },
  ),
);
