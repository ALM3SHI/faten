"use client";

import { create } from "zustand";
import { Navbar } from "@/components/navbar";
import { useHydrated } from "@/lib/use-hydrated";
import { History, Settings, Trash2, ArrowLeft, ThumbsUp, ThumbsDown } from "lucide-react";
import { useState, useRef, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import type { ChatResponse } from "@/lib/ai";
import type { SuggestedNavigation } from "@/store/workspaceStore";
import dynamic from "next/dynamic";
import { useLatch } from "@/lib/use-latch";

// Markdown rendering loads with the first answer; until then the text shows as is.
const BotMarkdown = dynamic(() => import("@/components/bot-markdown").then((m) => m.BotMarkdown), {
  ssr: false,
  loading: () => null,
});
import { SourceCards } from "@/components/chat/source-cards";
import { askChat } from "@/lib/ask-chat";
import { CARD_PATHS, cardsOf } from "@/lib/result-cards";
import { followUps, isWork, jobOf, stepsOf, type Step } from "@/lib/work";
import { shownAt } from "@/lib/shown-at";
import { useCompanion } from "@/store/companionStore";
import { usePlanStore } from "@/store/planStore";
import { useBackendStatus } from "@/lib/backend-status";
import { api, ApiError, NETWORK_ERROR_MESSAGE } from "@/lib/api";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { formatTime } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { Button, IconButton, buttonClass } from "@/components/ds/button";
import { AIService, Message as AIMessage } from "@/lib/ai";
import { LazyMotion, m as motion, AnimatePresence } from "framer-motion";

const motionFeatures = () => import("framer-motion").then((mod) => mod.domAnimation);
import { ChatInput } from "@/components/chat-input";
import { useChatUpload } from "@/components/chat/use-chat-upload";
import { ChatModeSwitch } from "@/components/tutor/mode-switch";
// Loaded only when the student attaches a file.
const UploadCard = dynamic(() => import("@/components/chat/upload-card").then((m) => m.UploadCard), { ssr: false });
const ChatHistoryDrawer = dynamic(() => import("@/components/chat-history-drawer").then((m) => m.ChatHistoryDrawer), { ssr: false });
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useWorkspaceStore, ChatMessage as Message } from "@/store/workspaceStore";
import { useChatHistoryStore } from "@/store/chatHistoryStore";
import { toast } from "@/lib/toast";
import { handoffFor } from "@/lib/faten-handoff";
import { FennecHome } from "@/components/fennec/home";
import { useSoon } from "@/lib/use-soon";

// the opening is only for a new chat, and a card comes with the first answer that did or found something
const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });
const ChatOpening = dynamic(() => import("@/components/chat/chat-opening").then((m) => m.ChatOpening), { ssr: false });
const WorkCard = dynamic(() => import("@/components/chat/work-card").then((m) => m.WorkCard), { ssr: false });
const WorkTrace = dynamic(() => import("@/components/chat/work-card").then((m) => m.WorkTrace), { ssr: false });
const ResultCard = dynamic(() => import("@/components/chat/result-card").then((m) => m.ResultCard), { ssr: false });

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ChatPageContent />
    </Suspense>
  );
}

const NEW_CHAT_WELCOME =
  "بدأنا محادثة جديدة. وش تبي تعرف؟";

// ── Manual navigation CTA helpers ─────────────────────────────────────
// The agent used to hard-redirect via `window.location.assign(path)` /
// `router.push(path)` when generate_semester_master_plan succeeded.
// That hijacks the user's reading flow — explicitly banned UX. We now
// extract the agent's NAVIGATE / navigate_to_page hints and render
// them as clickable CTA buttons under the bot bubble. The user
// navigates only when *they* click.
const NAV_PATH_META: Record<string, { label: string }> = {
  "/dashboard":  { label: "فتح «اليوم»" },
  "/time":       { label: "فتح «وقتي»" },
  "/record":     { label: "فتح «معدّلي»" },
  "/study":      { label: "ذاكر محاضرة" },
  "/exams":      { label: "فتح الاختبارات" },
  "/attendance": { label: "فتح الغياب" },
  "/advisor":    { label: "فتح المرشد الأكاديمي" },
  "/plan":       { label: "عرض الخطة الدراسية" },
  "/gpa":        { label: "فتح محاكي المعدل" },
  "/locations":  { label: "فتح الخريطة والقاعات" },
  "/pomodoro":   { label: "فتح جلسة تركيز" },
  "/profile":    { label: "فتح الملف الشخصي" },
  "/transcript": { label: "فتح السجل الأكاديمي" },
  "/schedule":   { label: "فتح الجدول" },
  "/community":  { label: "فتح تقييمات المواد" },
};

/** Older agent replies (and saved threads) may still point at retired paths. */
const LEGACY_PATHS: Record<string, string> = { "/map": "/locations" };

/** Translate an in-app path into an Arabic CTA label + glyph. Falls
 *  back to the raw path so unknown destinations still render a usable
 *  button (and we don't crash on an off-spec NAVIGATE payload). */
function labelForPath(path: string): { label: string } {
  // Match the bare path (ignore query/hash) against the meta table.
  const bare = path.split(/[?#]/)[0];
  if (NAV_PATH_META[bare]) return NAV_PATH_META[bare];
  if (bare.startsWith("/locations")) return NAV_PATH_META["/locations"];
  return { label: `الانتقال إلى ${bare}` };
}

/** Pull NAVIGATE (new schema) + navigate_to_page/open_page (legacy
 *  schema) out of a chat response and produce a deduped list of
 *  CTA hints to attach to the bot message. */
function extractSuggestedActions(response: ChatResponse): SuggestedNavigation[] {
  const out: SuggestedNavigation[] = [];
  const seen = new Set<string>();
  const push = (candidate: unknown) => {
    if (typeof candidate !== "string") return;
    if (!candidate.startsWith("/") || candidate.startsWith("//")) return;
    const [bare, rest = ""] = candidate.split(/(?=[?#])/);
    const rawPath: string = (LEGACY_PATHS[bare] ?? bare) + rest;
    if (seen.has(rawPath)) return;
    seen.add(rawPath);
    const meta = labelForPath(rawPath);
    out.push({ path: rawPath, label: meta.label });
  };

  // New schema: emit_client_action(type=NAVIGATE).
  for (const a of response.client_actions ?? []) {
    if (a?.type === "NAVIGATE") {
      push((a.payload as { path?: unknown } | undefined)?.path);
    }
  }
  // Legacy schema: tool calls in actions[].
  for (const a of response.actions ?? []) {
    if (a?.tool === "open_page" && a.args?.page) {
      const p = String(a.args.page).startsWith("/")
        ? a.args.page
        : `/${a.args.page}`;
      push(p);
    } else if (a?.tool === "navigate_to_page" && a.args?.roomId) {
      push(`/locations?target=${encodeURIComponent(String(a.args.roomId))}`);
    }
  }
  return out;
}

/**
 * Add the button to the mode built for this question («المرشد» or «ذاكر»)
 * when the agent did not already suggest it (lib/faten-handoff.ts).
 */
function withHandoff(actions: SuggestedNavigation[], question: string): SuggestedNavigation[] {
  const path = handoffFor(question);
  if (!path || actions.some((a) => a.path.split(/[?#]/)[0] === path)) return actions;
  const meta = labelForPath(path);
  return [...actions, { path, label: meta.label }];
}

/** Sleek inline CTA row. Uses Next.js <Link> for client-side SPA
 *  transition — no full page reload, the user just lands on the page
 *  with the chat history intact in localStorage / Firestore. */
/** Cards that say what was done. */
const RECEIPTS = new Set(["absence", "exam", "session", "goal"]);

/** Down with the answer, until its question reaches the top: a long answer is read from its beginning. */
function follow(box: HTMLElement, behavior: ScrollBehavior) {
  const asked = [...box.querySelectorAll("[data-asked]")].at(-1);
  const end = box.scrollHeight - box.clientHeight;
  const top = asked ? box.scrollTop + asked.getBoundingClientRect().top - box.getBoundingClientRect().top - 8 : end;
  box.scrollTo({ top: Math.min(end, top), behavior });
}

function NavigationCTA({ actions, latest }: { actions: SuggestedNavigation[]; /** Under the newest answer: فطن points at it, and on that page at what they came for. */ latest: boolean }) {
  if (!actions.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-2" dir="rtl">
      {actions.map((a, i) => (
        <Link
          key={a.path}
          href={a.path}
          data-fennec={latest && i === 0 ? "chat-next" : undefined}
          onClick={() => useCompanion.setState({ pointTo: shownAt(a.path, Boolean(usePlanStore.getState().plan?.tasks.length)) })}
          className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-info-line bg-info-soft px-4 text-small font-semibold text-info-ink motion-fast transition-colors hover:border-info-ink focus-ring"
        >
          <span>{a.label}</span>
          <ArrowLeft className="size-4 opacity-70 motion-fast transition-transform group-hover:-translate-x-0.5" aria-hidden />
        </Link>
      ))}
    </div>
  );
}

/** What the first presses here open. */
const SOON = [() => import("@/components/chat/work-card"), () => import("@/components/bot-markdown"), () => import("@/components/chat/result-card"), () => import("@/components/chat-history-drawer")];

function ChatPageContent() {
  useSoon(SOON);
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("query");
  const [hasInitialized, setHasInitialized] = useState(false);

  // one piece at a time: the box's letters are not the page's business (Composer)
  const setInput = useWorkspaceStore((s) => s.setChatInputDraft);
  const messages = useWorkspaceStore((s) => s.chatMessages);
  const setMessages = useWorkspaceStore((s) => s.setChatMessages);

  const [isLoading, setIsLoading] = useState(false);
  /** Stops the answer on its way. */
  const stopRef = useRef<AbortController | null>(null);
  /** Goes up when another conversation is opened: an answer to the one before is saved there, and not shown here. */
  const visitRef = useRef(0);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const historyMounted = useLatch(isHistoryOpen);
  useEffect(() => {
    void import("@/components/bot-markdown");
  }, []);
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false);
  const mounted = useHydrated();
  const scrollRef = useRef<HTMLDivElement>(null);
  const clearAllThreads = useChatHistoryStore((s) => s.clearAll);
  const activeId = useChatHistoryStore((s) => s.activeId);
  const threadCount = useChatHistoryStore((s) => s.threads.length);
  const deleteThread = useChatHistoryStore((s) => s.deleteThread);

  // Chat-history persistence (localStorage). The store materialises a
  // thread on the first user↔assistant exchange and updates it on every
  // subsequent message — no manual "save" button needed.
  const saveActiveThread = useChatHistoryStore((s) => s.saveActiveThread);
  const loadThreadFromStore = useChatHistoryStore((s) => s.loadThread);
  const startNewThread = useChatHistoryStore((s) => s.startNewThread);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // ── A transcript or timetable given in the chat ──
  const fileRef = useRef<HTMLInputElement>(null);
  const pickFile = () => fileRef.current?.click();
  const { upload, receive: receiveFile, answer: answerUpload, study: studyUpload, answerTyped, clear: clearUpload } = useChatUpload(
    (user, bot, paths) => {
      const now = new Date();
      const next: Message[] = [
        ...messages,
        { role: "user", content: user, timestamp: now },
        { role: "bot", content: bot, timestamp: now, suggestedActions: paths.map((path) => ({ path, ...labelForPath(path) })) },
      ];
      setMessages(next);
      saveActiveThread(next, conversationId);
    },
  );

  // ── Live streaming state (text arrives token by token) ──
  /** What the agent has done for this answer so far, as the server says it. */
  const [steps, setSteps] = useState<Step[]>([]);
  /** The same, for the moment the student stops him. */
  const stepsRef = useRef<Step[]>([]);
  const work = (next: (cur: Step[]) => Step[]) => setSteps((stepsRef.current = next(stepsRef.current)));
  const streamBufRef = useRef("");
  const flushRef = useRef<number | null>(null);
  const scheduleStreamFlush = () => {
    if (flushRef.current !== null) return;
    // eight times a second reads as writing; every frame holds a phone for as long as he writes
    flushRef.current = window.setTimeout(() => {
      flushRef.current = null;
      useLive.setState({ text: streamBufRef.current });
    }, 120);
  };
  const resetStream = useCallback(() => {
    if (flushRef.current !== null) window.clearTimeout(flushRef.current);
    flushRef.current = null;
    streamBufRef.current = "";
    useLive.setState({ text: "" });
    stepsRef.current = [];
    setSteps([]);
  }, []);

  const resetToNewConversation = useCallback(
    (options?: { clearInput?: boolean }) => {
      clearUpload();
      visitRef.current++;
      stopRef.current = null;
      resetStream();
      setIsLoading(false);
      startNewThread();
      setMessages([
        {
          role: "bot",
          content: NEW_CHAT_WELCOME,
          timestamp: new Date(),
        },
      ]);
      setConversationId(null);
      if (options?.clearInput) setInput("");
    },
    [setMessages, setInput, startNewThread, clearUpload, resetStream],
  );

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      const wasActive = activeId === threadId;
      deleteThread(threadId);
      if (wasActive) resetToNewConversation({ clearInput: true });
    },
    [activeId, deleteThread, resetToNewConversation],
  );


  useEffect(() => {
    if (scrollRef.current) follow(scrollRef.current, "smooth");
  }, [messages]);

  // ── Server wake-up (free hosting sleeps when idle) ──
  const backendStatus = useBackendStatus((st) => st.status);
  const [slowReply, setSlowReply] = useState(false);
  useEffect(() => {
    if (!isLoading) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSlowReply(false);
      return;
    }
    const t = setTimeout(() => setSlowReply(true), 8000);
    return () => clearTimeout(t);
  }, [isLoading]);

  // `base`: the conversation to continue from (a retry drops the failed turn first)
  const handleSend = async (overrideInput?: string, base: Message[] = messages) => {
    const textToSend = typeof overrideInput === "string" ? overrideInput : useWorkspaceStore.getState().chatInputDraft;
    if (!textToSend.trim() || isLoading) return;

    // «إيه» typed under «أثبّته؟» answers it, like the button.
    if (await answerTyped(textToSend)) {
      setInput("");
      return;
    }

    const userMessage: Message = {
      role: "user",
      content: textToSend,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (typeof overrideInput !== "string") {
      setInput("");
    }
    setIsLoading(true);
    const stop = (stopRef.current = new AbortController());
    const visit = visitRef.current;
    const here = () => visitRef.current === visit;
    // kept from the moment it is asked: a page closed while he writes loses nothing
    const thread = saveActiveThread([...base, userMessage], conversationId);

    try {
      const history: AIMessage[] = base.map(m => ({
        role: m.role === "bot" ? "assistant" : "user",
        content: m.content
      }));
      history.push({ role: "user", content: textToSend });

      const response = await AIService.chatStream(history, {
        conversationId,
        signal: stop.signal,
        onToken: (t) => {
          if (!here()) return;
          streamBufRef.current += t;
          scheduleStreamFlush();
        },
        onStatus: (tool, about) => {
          if (!here()) return;
          // Text streamed before a tool call (or before a retry) is a
          // preamble — clear it and show what the agent is doing instead.
          streamBufRef.current = "";
          useLive.setState({ text: "" });
          if (isWork(tool)) work((cur) => [...cur, { tool, about }]);
        },
        onStep: (tool, ok) => here() && work((cur) => {
          const i = cur.findIndex((s) => s.tool === tool && s.ok === undefined);
          return cur.map((s, j) => (j === i ? { ...s, ok } : s));
        }),
      });
      if (here()) resetStream();
      if (here() && response.conversationId) setConversationId(response.conversationId);

      const botMessage: Message = {
        role: "bot",
        content: response.message,
        timestamp: new Date(),
        actions: response.actions,
        // Surface any NAVIGATE / navigate_to_page / open_page hints as
        // clickable CTA buttons — never as an auto-redirect.
        suggestedActions: withHandoff(extractSuggestedActions(response), userMessage.content),
        // When the backend classified the reply as an error
        // (api_limit / api_auth / …), tag the message so the render
        // layer styles it as a warning bubble.
        errorType: response.error_type ?? null,
      };
      const finalMessages = [...base, userMessage, botMessage];
      if (!here()) {
        // unless it was deleted meanwhile
        if (useChatHistoryStore.getState().threads.some((t) => t.id === thread)) saveActiveThread(finalMessages, response.conversationId ?? null, thread);
        return;
      }
      setMessages(finalMessages);
      // Persist this exchange to the history sidebar.
      saveActiveThread(finalMessages, response.conversationId ?? null);
      setIsLoading(false);
    } catch (error) {
      if (!here()) return;
      if (stop.signal.aborted) {
        // what was written so far stays, as his answer
        const soFar = streamBufRef.current.trim();
        // what he had already changed stays changed: it is said
        const changed = [...new Set(stepsRef.current.filter((s) => s.ok && jobOf(s.tool).changed).map((s) => jobOf(s.tool).done))];
        const before = changed.length ? ` قبلها ${changed.join("، و")}.` : "";
        resetStream();
        const kept: Message[] = [...base, userMessage, { role: "bot", content: soFar ? `${soFar}\n\nوقّفته هنا.${before}` : `وقّفته.${before} اسألني متى ما تبي.`, timestamp: new Date() }];
        setMessages(kept);
        saveActiveThread(kept, conversationId);
        setIsLoading(false);
        return;
      }
      resetStream();
      console.error("Chat error:", error);
      // Surface the real server-side message when we can — the previous
      // generic "خطأ في الاتصال" hid the actual cause (missing API key,
      // 401 token, etc.) and made debugging painful.
      const detail =
        error instanceof Error && error.message
          ? error.message
          : "فشل غير معروف.";
      const isNetwork =
        (error instanceof ApiError && error.status === 0) ||
        /failed to fetch|networkerror|typeerror/i.test(detail);
      // A busy or waking server is not the student's problem to decode:
      // no error codes, just what happened and the retry button below.
      const busy = error instanceof ApiError && (error.status === 429 || error.status >= 500);
      const friendly = isNetwork
        ? NETWORK_ERROR_MESSAGE
        : busy
          ? "فطن مشغول شوي الحين وما قدر يجاوب. جرّب مرة ثانية بعد لحظات."
          : `ما قدرت أجاوب هالمرة: ${detail}`;
      setMessages((prev) => [...prev, {
        role: "bot",
        content: friendly,
        timestamp: new Date(),
        // Tag the bubble as an error so render renders it in warning
        // style (orange border, alert icon) instead of normal bot style.
        errorType: isNetwork ? "network" : "agent_error",
      }]);
      setIsLoading(false);
    }
  };
  // A question from another page is asked once, on arrival: handed over
  // (lib/ask-chat.ts), or in the address, from where it is then taken off.
  useEffect(() => {
    if (hasInitialized) return;
    const question = askChat.take() ?? initialQuery;
    if (question) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot guard for the URL query
      setHasInitialized(true);
      if (initialQuery) window.history.replaceState(window.history.state, "", window.location.pathname);
      setTimeout(() => {
        void handleSend(question);
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, hasInitialized]);

  const askNow = useRef(handleSend);
  useEffect(() => {
    askNow.current = handleSend;
  });
  // فطن is asked while this page is open: here and now
  useEffect(() => askChat.whenOpen((q) => void askNow.current(q)), []);

  /** Nothing asked yet: the page opens with the day instead of a greeting. */
  const fresh = !messages.some((m) => m.role === "user");
  const firstAsked = messages.findIndex((m) => m.role === "user");

  return (
    <LazyMotion features={motionFeatures}>
    <div className="ds-page flex h-[calc(100dvh-var(--bottom-nav-h))] flex-col overflow-hidden bg-canvas text-ink" dir="rtl">
      <Navbar />

      {/* a page to read: فطن keeps to the places made for him */}
      <main data-fennec-kept className="flex-1 flex overflow-hidden w-full p-4 pt-20 gap-4">

        {/* CHAT CENTER */}
        <motion.div
          initial={false}
          className="h-full flex flex-col relative transition-all duration-500 w-full max-w-5xl mx-auto"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer?.files?.[0];
            if (dropped) void receiveFile(dropped);
          }}
        >
          <h1 className="sr-only">اسأل فطن</h1>
          {/* Control bar: history, the three modes of فطن, settings. */}
          <div className="mb-2 flex shrink-0 items-center justify-between gap-1 pb-2 sm:gap-2 sm:px-1">
            {/* Right: History */}
            <Button variant="quiet" size="sm" onClick={() => setIsHistoryOpen(true)} className="text-ink-muted hover:text-ink max-sm:size-11 max-sm:px-0">
              <History aria-hidden />
              {/* Visible on wider screens; always the button's name. */}
              <span className="sr-only sm:not-sr-only">سجل الدردشات</span>
            </Button>

            {/* Middle: general chat ↔ guided study mode (/tutor) */}
            <ChatModeSwitch active="chat" />

            {/* Left: Settings dropdown (Task 2) */}
            <DropdownMenu>
              <DropdownMenuTrigger className={buttonClass({ variant: "quiet", size: "sm", className: "text-ink-muted hover:text-ink max-sm:size-11 max-sm:px-0" })}>
                <span className="sr-only sm:not-sr-only">الإعدادات</span>
                <Settings aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56 border border-line bg-surface-raised text-ink shadow-menu">
                <DropdownMenuItem
                  onClick={() => setClearHistoryOpen(true)}
                  className="gap-2 text-small text-danger-ink focus:bg-danger-soft focus:text-danger-ink"
                >
                  <Trash2 className="size-4" aria-hidden />
                  <span>حذف كل المحادثات</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Heard, not seen: the answer itself is not read out while it is being written. */}
          <p role="status" className="sr-only">
            {!isLoading && messages.length > 1 && messages[messages.length - 1].role === "bot" && messages[messages.length - 2]?.role === "user"
              ? messages[messages.length - 1].errorType
                ? "ما وصل الجواب."
                : "وصل الجواب."
              : ""}
          </p>

          {/* Messages Container */}
          <div
            ref={scrollRef}
            className="flex flex-1 flex-col gap-7 overflow-y-auto px-2 pb-32 *:mx-auto *:w-full *:max-w-3xl sm:px-6"
            dir="rtl"
          >
            {(backendStatus === "waking" || backendStatus === "down") && (
                <div className="mx-auto max-w-md rounded-card border border-warning-line bg-warning-soft px-4 py-2 text-center text-small text-warning-ink" role="status">
                  {backendStatus === "waking"
                    ? "فطن يصحى… أول سؤال بعد فترة هدوء ياخذ لين دقيقة."
                    : "تعذّر الوصول للمساعد حالياً. تحقق من اتصالك وحاول بعد قليل."}
                </div>
              )}
            <AnimatePresence initial={false}>
              {messages.map((msg, idx) => {
                // a greeting before the first question says nothing once it is asked
                if (idx < firstAsked || fresh) return null;
                const isBot = msg.role === "bot";
                const isError = Boolean(isBot && msg.errorType);
                const newest = idx === messages.length - 1;
                const cards = isBot && !isError ? cardsOf(msg.actions) : [];
                const ways = (msg.suggestedActions ?? []).filter((a) => !cards.some((c) => CARD_PATHS[c.kind].includes(a.path.split(/[?#]/)[0])));
                return (
                  <motion.div
                    key={idx}
                    data-asked={isBot ? undefined : ""}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      "flex w-full",
                      isBot ? "justify-start" : "justify-end"
                    )}
                  >
                    {/* Bubble */}
                    <div className={cn(
                      "flex min-w-0 flex-col gap-2",
                      isBot ? "w-full items-start" : "max-w-[85%] items-end sm:max-w-[75%]"
                    )}>
                      {/* a receipt says by itself what was done: only work beyond it is named */}
                      {isBot && !isError && stepsOf(msg.actions).length > cards.filter((c) => RECEIPTS.has(c.kind)).length && <WorkTrace steps={stepsOf(msg.actions)} />}
                      {/* The student's words in a bubble; the answer is the page's own text. There is one
                          فطن, by the box, not a portrait beside every line. */}
                      <div className={cn(
                        "max-w-full text-start text-body",
                        !isBot && "rounded-dialog rounded-tl-sm bg-info-soft px-4 py-2.5 text-ink",
                        isBot && !isError && "text-ink",
                        // A system notice, not an answer to act on.
                        isBot && isError && "rounded-card border border-warning-line bg-warning-soft px-4 py-3 text-ink"
                      )}>
                        {isBot ? (
                          isError ? (
                            <p className="flex gap-2 whitespace-pre-wrap break-words">
                              <AlertTriangle className="mt-1 size-4 shrink-0 text-warning-ink" aria-hidden />
                              <span>{msg.content}</span>
                            </p>
                          ) : (
                            <BotMarkdown content={msg.content} />
                          )
                        ) : (
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        )}
                      </div>
                      {isError && idx === messages.length - 1 && messages[idx - 1]?.role === "user" && !isLoading && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            const question = messages[idx - 1].content;
                            // the failed question and its error go; the question is asked again
                            const base = messages.slice(0, idx - 1);
                            setMessages(base);
                            void handleSend(question, base);
                          }}
                        >
                          <RotateCcw aria-hidden /> أعد السؤال
                        </Button>
                      )}
                      {cards.map((card, i) => (
                        <ResultCard key={`${card.kind}-${i}`} card={card} at={msg.timestamp} latest={newest && !isLoading} />
                      ))}
                      {isBot && !isError && <SourceCards content={msg.content} actions={msg.actions} />}
                      {isBot && !isError && idx > 0 && messages[idx - 1]?.role === "user" && (
                        <ReplyFeedback
                          msg={msg}
                          question={messages[idx - 1].content}
                          conversationId={conversationId}
                          onRated={(rating) =>
                            setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, feedback: rating } : m)))
                          }
                        />
                      )}
                      {/* Manual navigation CTAs — only rendered if the
                          agent suggested a destination. Click is the
                          ONLY way the page changes. */}
                      {isBot && <NavigationCTA actions={ways} latest={newest} />}
                      {isBot && !isError && newest && !isLoading && (
                        <FollowUps questions={followUps(msg.actions, messages.filter((m) => m.role === "user").map((m) => m.content))} onAsk={(q) => void handleSend(q)} />
                      )}
                      <span className="nums px-1 text-caption text-ink-muted" suppressHydrationWarning>
                        {mounted
                          ? formatTime(msg.timestamp)
                          : ""}
                      </span>
                    </div>
                  </motion.div>
                );
              })}

              {isLoading && (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full"
                >
                  <LiveAnswer steps={steps} waking={slowReply && steps.length === 0} scroller={scrollRef} />
                </motion.div>
              )}
            </AnimatePresence>
            {upload && (
              <UploadCard
                upload={upload}
                busy={isLoading}
                onAnswer={(yes) => void answerUpload(yes)}
                onPickAnother={pickFile}
                onStudy={() => studyUpload()}
              />
            )}
            {!isLoading && !upload && fresh && <ChatOpening onAsk={(q) => void handleSend(q)} onPick={pickFile} />}

          </div>

          {/* Floating Input Pill */}
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-canvas from-60% to-transparent px-2 pt-6 pb-4 sm:px-4">
            {/* his place: beside the box where there is room, on it where there is none */}
            <div className="pointer-events-none absolute bottom-4 left-0 hidden h-0 w-[calc((100%-48rem)/2)] min-[84rem]:block">
              <FennecHome from={0.4} to={0.6} />
            </div>
            <div className="relative mx-auto h-0 max-w-3xl min-[84rem]:hidden">
              <FennecHome from={0} to={0.02} />
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              aria-label="ملف السجل أو الجدول"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (picked) void receiveFile(picked);
              }}
            />
            <Composer
              onStop={() => stopRef.current?.abort()}
              onAttach={pickFile}
              onSend={() => handleSend()}
              isLoading={isLoading}
            />
          </div>
        </motion.div>

      </main>

      {/* Drawers / Modals — overlay layer above the workspace */}
      <ConfirmDialog
        open={clearHistoryOpen}
        onOpenChange={setClearHistoryOpen}
        title="حذف كل المحادثات"
        description={`بتنحذف محادثاتك كلها${threadCount ? ` (${threadCount})` : ""}، مو بس هذي. ما ترجع بعدها.`}
        confirmLabel="احذفها كلها"
        destructive
        onConfirm={() => {
          clearAllThreads();
          resetToNewConversation({ clearInput: true });
          toast.success("انحذفت كل المحادثات");
        }}
      />

      {historyMounted && (
      <ChatHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelectThread={(id) => {
          const thread = loadThreadFromStore(id);
          if (!thread) return;
          clearUpload();
          visitRef.current++;
          stopRef.current = null;
          resetStream();
          setIsLoading(false);
          setMessages(thread.messages);
          setConversationId(thread.conversationId);
          setIsHistoryOpen(false);
        }}
        onDeleteThread={handleDeleteThread}
        onNewThread={() => {
          resetToNewConversation();
          setIsHistoryOpen(false);
        }}
      />
      )}
    </div>
    </LazyMotion>
  );
}

/** The answer as it is being written. Kept apart from the page: each new word draws this, and not the whole conversation. */
const useLive = create(() => ({ text: "" }));

function LiveAnswer({ steps, waking, scroller }: { steps: Step[]; waking: boolean; scroller: React.RefObject<HTMLDivElement | null> }) {
  const text = useLive((s) => s.text);
  useEffect(() => {
    if (text && scroller.current) follow(scroller.current, "auto");
  }, [text, scroller]);
  if (!text) return <WorkCard steps={steps} waking={waking} />;
  return (
    <div className="space-y-2 text-start text-body text-ink">
      <WorkTrace steps={steps.filter((s) => s.ok !== false)} />
      <BotMarkdown content={text} />
    </div>
  );
}

/** The box, with its letters to itself: the conversation above is not drawn again for each one. */
function Composer(props: Omit<React.ComponentProps<typeof ChatInput>, "value" | "onChange">) {
  const value = useWorkspaceStore((s) => s.chatInputDraft);
  const onChange = useWorkspaceStore((s) => s.setChatInputDraft);
  return <ChatInput value={value} onChange={onChange} {...props} />;
}

/** What is worth asking next, from what the answer was made of. */
function FollowUps({ questions, onAsk }: { questions: string[]; onAsk: (q: string) => void }) {
  if (!questions.length) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label="أسئلة تكمّل">
      {questions.map((q) => (
        <Button key={q} size="sm" onClick={() => onAsk(q)} className="h-auto min-h-9 max-w-full whitespace-normal rounded-full py-1.5 text-start font-medium">
          {q}
        </Button>
      ))}
    </div>
  );
}

// ── 👍/👎 on a reply ────────────────────────────────────────────────
function ReplyFeedback({
  msg,
  question,
  conversationId,
  onRated,
}: {
  msg: Message;
  question: string;
  conversationId: string | null;
  onRated: (rating: "up" | "down" | null) => void;
}) {
  const [askWhy, setAskWhy] = useState(false);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const tools = Array.isArray(msg.actions)
    ? msg.actions.map((a: { tool?: string }) => a?.tool).filter((t): t is string => typeof t === "string")
    : [];

  const send = async (rating: "up" | "down" | null, note = "") => {
    onRated(rating);
    try {
      await api.post("/api/feedback", {
        rating,
        question: question.slice(0, 2000),
        answer: msg.content.slice(0, 20000),
        comment: note,
        conversationId,
        tools,
      });
    } catch {
      /* rating is best-effort */
    }
  };

  const click = (rating: "up" | "down") => {
    const next = msg.feedback === rating ? null : rating;
    setSent(false);
    setAskWhy(next === "down");
    void send(next);
  };

  return (
    <div className="flex flex-col gap-1.5 items-start">
      <div className="flex items-center gap-1" role="group" aria-label="قيّم الرد">
        {(["up", "down"] as const).map((r) => (
          <IconButton
            key={r}
            label={r === "up" ? "رد مفيد" : "رد غير مفيد"}
            onClick={() => click(r)}
            aria-pressed={msg.feedback === r}
            className={cn(
              "size-9 text-ink-muted [&_svg]:size-4",
              msg.feedback === r && (r === "up" ? "bg-success-soft text-success-ink hover:bg-success-soft" : "bg-danger-soft text-danger-ink hover:bg-danger-soft"),
            )}
          >
            {r === "up" ? <ThumbsUp aria-hidden /> : <ThumbsDown aria-hidden />}
          </IconButton>
        ))}
        {sent && <span className="ms-1 text-caption text-ink-muted" role="status">شكراً، وصلت ملاحظتك.</span>}
      </div>
      {askWhy && !sent && (
        <form
          className="flex w-full min-w-0 max-w-sm items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send("down", comment.trim());
            setSent(true);
            setAskWhy(false);
          }}
        >
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            aria-label="وش كان الخطأ؟ (اختياري)"
            placeholder="وش كان الخطأ؟ (اختياري)"
            className="h-9 min-w-0 flex-1 rounded-control border border-line-strong bg-surface px-3 text-small text-ink placeholder:text-ink-muted focus-ring"
          />
          <Button type="submit" variant="primary" size="sm">إرسال</Button>
        </form>
      )}
    </div>
  );
}
