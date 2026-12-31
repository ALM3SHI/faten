"use client";

/**
 * «المذاكرة الذكية الديناميكية» — a private tutor that runs one lecture:
 * upload → lecture map → topic by topic (goal, explanation, checks, adaptive
 * mastery quiz, targeted re-teaching) → final exam → review plan.
 *
 * The server keeps the learning state (backend/services/tutor). This page
 * renders it, sends one action at a time with the version it last saw, and
 * reloads if another tab or device moved the session on.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ds/button";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  Check,
  NotebookPen,
  Loader2,
  PauseCircle,
  PlayCircle,
  Presentation,
  RotateCcw,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Navbar } from "@/components/navbar";
import { CourseBar, useFocusPage } from "@/components/tutor/course-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import { useBoardMode } from "@/lib/use-board-mode";
import { useOutlineOpen } from "@/lib/use-outline-open";
import { CourseContext, StudentBlock, TutorBlock } from "@/components/tutor/blocks";
import { FocusTimer } from "@/components/tutor/focus-timer";
import dynamic from "next/dynamic";
import { CourseOutline } from "@/components/tutor/course-outline";
import { LectureRef } from "@/components/tutor/lesson-visual";
import { AskBar } from "@/components/tutor/ask-bar";
import { ApiError } from "@/lib/api";
import { logPomodoroSession, todayYmd } from "@/lib/pomodoro";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FOCUS,
  STATUS_LABEL,
  clockSkew,
  isConflict,
  lectureTerms,
  loadSession,
  masteredCount,
  mergeTerms,
  nowWithSkew,
  resetLecture,
  resumeFocus,
  saveFocus,
  messagesOfSection,
  sectionOf,
  sendStep,
  tutorHandoff,
  type Action,
  type Block,
  type AnswerPayload,
  type FocusState,
  type ReportReason,
  type Session,
  type TutorMessage,
} from "@/lib/tutor";
import type { Tool } from "@/components/fennec/desk";
import { useCompanion } from "@/store/companionStore";
import { feel } from "@/store/fennecStore";
import { usePomodoroStore } from "@/store/pomodoroStore";
import { useProfileStore } from "@/store/profileStore";
import { reviewQueue } from "@/lib/review-queue";
import { finishSession } from "@/lib/study-session";
import { useStudyStore } from "@/store/studyStore";
import { count } from "@/lib/format-date";

// Loaded when first needed, so the lesson opens with less to download: the
// original-slide dialog, the phone's course drawer and the restart dialog.
const SlideViewer = dynamic(() => import("@/components/tutor/slide-viewer").then((m) => m.SlideViewer), { ssr: false });
const TopicPanel = dynamic(() => import("@/components/tutor/topic-panel").then((m) => m.TopicPanel), { ssr: false });
const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });
const MistakesDialog = dynamic(() => import("@/components/tutor/mistakes-dialog").then((m) => m.MistakesDialog), { ssr: false });
const DeskCanvas = dynamic(() => import("@/components/fennec/desk-canvas"), { ssr: false });
const ExamClock = dynamic(() => import("@/components/tutor/exam-clock").then((m) => m.ExamClock), { ssr: false });

export default function TutorPage() {
  return (
    <Suspense fallback={<div className="ds-page min-h-screen bg-canvas text-ink" />}>
      <TutorContent />
    </Suspense>
  );
}

function TutorContent() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("lecture");
  // The tutor has no home of its own any more: uploading and the list of
  // lectures live in «ذاكر محاضرة» (/study), next to the quick review.
  useEffect(() => {
    if (!id) router.replace("/study");
  }, [id, router]);
  return id ? (
    <StudySession key={id} id={id} startReview={params.get("review") === "1"} linkTopic={params.get("topic")} onExit={() => router.push("/study")} />
  ) : (
    <div className="ds-page min-h-screen bg-canvas text-ink" aria-busy="true" />
  );
}

// ══════════════════════════════════════════════════════════════════
//  Session
// ══════════════════════════════════════════════════════════════════

const BUSY_LABEL: Record<string, string> = {
  next: "أجهّز الخطوة التالية…",
  answer: "أصحّح إجابتك…",
  reexplain: "أجهّز شرحاً بطريقة مختلفة…",
  ask: "أبحث في المحاضرة عن إجابة سؤالك…",
  final: "أجهّز الاختبار الشامل…",
  test_out: "أجهّز أسئلة الإتقان…",
  review: "أجهّز المراجعة…",
  report: "أستبعد السؤال…",
  goto: "أنقلك للموضوع…",
  deep_dive: "أجهّز صفحة التعمّق في المفهوم…",
  practice_mistakes: "أجهّز أسئلة على أخطائك…",
  finish_final: "انتهى الوقت — أجهّز النتيجة…",
};

/** What his paws do meanwhile: the lecture's pages, the red pen, or the lesson being written. */
const BUSY_HANDS: Record<string, Tool> = { next: "type", answer: "write", reexplain: "type", ask: "leaf", final: "type", test_out: "type", review: "leaf", goto: "leaf", deep_dive: "leaf", practice_mistakes: "type", finish_final: "count" };

/** Actions that stay usable while a question is open. */
const WHILE_PENDING = new Set(["hint", "reexplain", "reveal", "save_cards"]);

function StudySession({ id, startReview, linkTopic, onExit }: { id: string; startReview?: boolean; linkTopic?: string | null; onExit: () => void }) {
  const [session, setSession] = useState<Session | null>(() => (tutorHandoff.session && tutorHandoff.session.lecture.id === id ? tutorHandoff.session : null));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ message: string; retry: { action: string; payload: Record<string, unknown> } | null } | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [board, setBoard] = useBoardMode();
  const [outlineOpen, setOutlineOpen] = useOutlineOpen();
  useFocusPage();
  const [slide, setSlide] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [skew, setSkew] = useState(() => (tutorHandoff.session && tutorHandoff.session.lecture.id === id ? clockSkew(tutorHandoff.session.focus?.serverNow) : 0));
  const prefs = useProfileStore((s) => s.preferences);
  const router = useRouter();
  const [nextReview] = useState(() => reviewQueue.after(id));
  useEffect(() => reviewQueue.opened(id), [id]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const s = await loadSession(id);
      setSession(s);
      setSkew(clockSkew(s.focus?.serverNow));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "تعذّر فتح الجلسة.");
    }
  }, [id]);

  useEffect(() => {
    if (tutorHandoff.session && tutorHandoff.session.lecture.id === id) {
      tutorHandoff.session = null;
      return;
    }
    let alive = true;
    loadSession(id)
      .then((s) => {
        if (!alive) return;
        setSession(s);
        setSkew(clockSkew(s.focus?.serverNow));
      })
      .catch((e) => alive && setLoadError(e instanceof Error ? e.message : "تعذّر فتح الجلسة."));
    return () => {
      alive = false;
    };
  }, [id]);

  const messages = useMemo(() => session?.messages ?? [], [session?.messages]);
  // One part of the lecture at a time: moving to another topic opens its own
  // page instead of piling its lesson under the last one's.
  const section = session ? sectionOf(session.state) : "";
  const shown = useMemo(() => messagesOfSection(messages, section), [messages, section]);
  // What is new is read from its beginning: a lesson opens at its title, not at
  // the question under it.
  const seen = useRef<{ section: string; seq: number } | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    const newest = shown[shown.length - 1]?.seq ?? 0;
    if (!el || !newest) return;
    const before = seen.current;
    seen.current = { section, seq: newest };
    if (before?.section === section && before.seq === newest) return;
    const fresh = before?.section === section ? shown.filter((m) => m.seq > before.seq) : null;
    // on opening the page: the last lesson part, or whatever came last
    const target =
      fresh?.find((m) => m.role === "tutor") ??
      (before ? shown[0] : ([...shown].reverse().find((m) => m.blocks.some((b) => b.type === "lesson" || b.type === "goal" || b.type === "map")) ?? shown[shown.length - 1]));
    const row = el.querySelector<HTMLElement>(`[data-seq="${target?.seq}"]`);
    // the button that was pressed may be gone: the keyboard goes on from what is new
    if (row && fresh && document.activeElement === document.body) {
      row.tabIndex = -1;
      row.style.outline = "none";
      row.focus({ preventScroll: true });
    }
    if (row) el.scrollTo({ top: Math.max(0, row.offsetTop - el.offsetTop - 16), behavior: fresh ? "smooth" : "auto" });
  }, [shown, section]);
  const teacher = useCompanion((s) => s.mode !== "off");
  // the verdict shows on him too: glad with a right answer, and with a wrong one he thinks it over with them
  const verdictOf = useRef(0);
  useEffect(() => {
    const last = messages[messages.length - 1];
    const before = verdictOf.current;
    verdictOf.current = last?.seq ?? 0;
    if (!before || !last || last.seq === before || last.role !== "tutor") return;
    const mark = last.blocks.find((b) => b.type === "feedback");
    if (mark) feel(mark.correct ? "proud" : "think", { ms: 3200 });
  }, [messages]);
  // The question sits under its lesson: say so while it is off screen.
  const pendingQid = session?.state.pending?.question.id ?? null;
  const [questionSeen, setQuestionSeen] = useState(true);
  /** The last answer missed, and there is another go at it. */
  const retry = Boolean(messages[messages.length - 1]?.blocks.some((b) => b.type === "feedback" && b.retry));
  const questionRow = useCallback(() => {
    const seq = pendingQid ? lastSeqWithQuestion(messages, pendingQid) : -1;
    return scrollRef.current?.querySelector<HTMLElement>(`[data-seq="${seq}"]`) ?? null;
  }, [messages, pendingQid]);
  useEffect(() => {
    const row = questionRow();
    if (!row || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setQuestionSeen(e.isIntersecting), { root: scrollRef.current, rootMargin: "0px 0px -80px 0px" });
    io.observe(row);
    return () => {
      io.disconnect();
      setQuestionSeen(true);
    };
  }, [questionRow, shown]);
  // the wait for a reply shows under what is on screen
  useEffect(() => {
    if (busy) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [busy]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      if (!session || busy) return;
      setBusy(action);
      setFailed(null);
      try {
        const res = await sendStep(id, action, payload, session.state.version);
        setSession((s) => (s ? { ...s, state: res.state, messages: [...s.messages, ...res.messages] } : s));
      } catch (e) {
        if (isConflict(e)) {
          toast.info(e instanceof Error ? e.message : "تحدّثت الجلسة.");
          await load();
        } else {
          const message = e instanceof Error ? e.message : "حدث خطأ. حاول مرة أخرى.";
          // 4xx with a clear reason (e.g. "answer first") needs no retry button.
          const retryable = !(e instanceof ApiError) || e.status === 0 || e.status >= 500 || e.status === 429;
          setFailed({ message, retry: retryable ? { action, payload } : null });
        }
      } finally {
        setBusy(null);
      }
    },
    [session, busy, id, load],
  );

  // Opened from "مراجعة اليوم" (home card or the morning push): start the review once.
  const reviewStarted = useRef(false);
  useEffect(() => {
    if (!startReview || reviewStarted.current || !session || busy) return;
    const st = session.state;
    const can = st.reviewDue.length > 0 && st.phase !== "final" && st.phase !== "review" && (!st.pending || st.pending.context === "check");
    const t = window.setTimeout(() => {
      reviewStarted.current = true;
      if (can) void act("review");
    }, 0);
    return () => window.clearTimeout(t);
  }, [startReview, session, busy, act]);

  // ── a link per lesson: the address names the topic on screen ──
  // Opened with ?topic=t3 (a bookmark, a link from another device): go there
  // once, unless that would interrupt a test in progress.
  const linkHandled = useRef(!linkTopic);
  useEffect(() => {
    if (linkHandled.current || !session || busy) return;
    const st = session.state;
    const known = session.lecture.topics.some((t) => t.id === linkTopic);
    const inTest = st.phase === "final" || st.phase === "review" || (st.pending && st.pending.context !== "check");
    const t = window.setTimeout(() => {
      linkHandled.current = true;
      if (known && !inTest && !(st.phase === "topic" && st.currentTopicId === linkTopic)) void act("goto", { topicId: linkTopic });
    }, 0);
    return () => window.clearTimeout(t);
  }, [linkTopic, session, busy, act]);
  // …and follows the student: moving to another topic updates the address.
  const topicOnScreen = session?.state.phase === "topic" ? session.state.currentTopicId : null;
  useEffect(() => {
    if (!session || !linkHandled.current) return;
    const url = new URL(window.location.href);
    if ((url.searchParams.get("topic") ?? null) === topicOnScreen) return;
    if (topicOnScreen) url.searchParams.set("topic", topicOnScreen);
    else url.searchParams.delete("topic");
    url.searchParams.delete("review");
    window.history.replaceState(window.history.state, "", url);
  }, [session, topicOnScreen, busy]);

  // ── review cards (existing flashcards with spaced repetition) ──
  const addPack = useStudyStore((s) => s.addPack);
  const packs = useStudyStore((s) => s.packs);
  const addTermsToPack = useStudyStore((s) => s.addTerms);
  const saveCards = useCallback(
    (topicId?: string) => {
      if (!session) return;
      const lec = session.lecture;
      const terms = lectureTerms(lec, topicId);
      if (!terms.length) return toast.info("ما فيه مصطلحات لهذا الموضوع.");
      const existing = packs.find((p) => p.lectureId === lec.id);
      if (existing) {
        const { added } = mergeTerms(existing.key_terms, terms);
        addTermsToPack(existing.id, terms);
        toast.success(added ? `أضفت ${count(added, "بطاقة", "بطاقات", "بطاقتين")} إلى «${existing.title}» في صفحة المذاكرة.` : "المصطلحات موجودة في بطاقاتك من قبل.");
      } else {
        addPack({
          fileName: lec.fileName,
          title: lec.title,
          summary: lec.topics.map((t) => `${t.title}${t.summary ? ` — ${t.summary}` : ""}`),
          key_terms: terms,
          quiz: [],
          lectureId: lec.id,
        });
        toast.success(`أضفت ${count(terms.length, "بطاقة", "بطاقات", "بطاقتين")} للمراجعة، تجدها في «ذاكر محاضرة ← ملفاتك».`);
      }
    },
    [session, packs, addPack, addTermsToPack],
  );

  const onAction = (a: Action) => {
    if (a.id === "save_cards") return saveCards(session?.state.currentTopicId ?? undefined);
    void act(a.id, a.payload ?? {});
  };

  // ── focus timer ──
  const focus: FocusState = useMemo(() => {
    const f = session?.focus;
    if (f && f.mode !== undefined && f.focusMin) return f;
    return { ...DEFAULT_FOCUS, focusMin: prefs.pomodoroFocus || 25, breakMin: prefs.pomodoroShortBreak || 5 };
  }, [session?.focus, prefs.pomodoroFocus, prefs.pomodoroShortBreak]);

  const changeFocus = useCallback(
    (next: FocusState) => {
      setSession((s) => (s ? { ...s, focus: next } : s));
      // Saved right away (no debounce) so leaving the page never loses a pause/resume.
      saveFocus(id, next).catch(() => toast.warning("ما انحفظ المؤقت في حسابك، بس يشتغل على هذا الجهاز."));
    },
    [id],
  );

  const resume = () => {
    setPaused(false);
    if (focus.mode !== "idle" && focus.pausedAt) changeFocus(resumeFocus(focus, nowWithSkew(skew)));
  };

  // opened with «ابدأ» on a session of the plan: finish it from here
  const planned = usePomodoroStore((s) => (s.activeTask?.lectureId === id ? s.activeTask : null));
  const endPlanned = () => {
    if (planned?.planTaskKey) finishSession(planned.planTaskKey);
    usePomodoroStore.getState().setActiveTask(null);
    toast.success("خلّصت جلستك، وسجّلناها في خطتك.");
  };

  const focusDone = useCallback(
    (minutes: number) => {
      toast.success("كفو! خلصت جلسة تركيز. خذ 5 دقايق راحة.");
      logPomodoroSession({
        courseCode: "مذاكرة",
        courseName: session?.lecture.title ?? "المذاكرة الذكية",
        duration: minutes,
        type: "focus",
        date: todayYmd(),
        completedAt: new Date().toISOString(),
      }).catch(() => undefined);
    },
    [session?.lecture.title],
  );

  if (loadError) {
    return (
      <Shell>
        <div className="max-w-md mx-auto text-center space-y-4 pt-10">
          <p className="text-danger-ink">{loadError}</p>
          <div className="flex justify-center gap-2">
            <Button variant="bare" type="button" onClick={() => void load()} className="h-10 px-4 key rounded-control border border-transparent bg-brand text-on-brand font-bold">إعادة المحاولة</Button>
            <Button variant="bare" type="button" onClick={onExit} className="h-10 px-4 key rounded-control border border-line-strong bg-surface font-bold">محاضراتي</Button>
          </div>
        </div>
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <div className="flex justify-center pt-20 text-ink-muted" role="status">
          <Loader2 className="w-6 h-6 animate-spin" aria-hidden />
          <span className="sr-only">نفتح الجلسة…</span>
        </div>
      </Shell>
    );
  }

  const { lecture, state } = session;
  const { mastered, total } = masteredCount(state);
  const pendingId = state.pending?.question.id ?? null;
  const lastTutor = [...messages].reverse().find((m) => m.role === "tutor");
  const actions = (lastTutor?.actions ?? []).filter((a) => !pendingId || WHILE_PENDING.has(a.id));
  const current = lecture.topics.find((t) => t.id === state.currentTopicId);
  const lastPendingSeq = pendingId ? lastSeqWithQuestion(messages, pendingId) : -1;
  const lectureRef = { id: lecture.id, fileHash: lecture.fileHash };
  const course = { lecture, state, onGoto: (topicId: string) => void act("goto", { topicId }) };

  const subtitle =
    state.phase === "final" && state.final
      ? `الاختبار الشامل · السؤال ${state.final.index + 1} من ${state.final.total}`
      : current
        ? `${current.title} · ${STATUS_LABEL[state.topics[current.id]?.status ?? "in_progress"]}`
        : state.phase === "done"
          ? "أنهيت المحاضرة"
          : "خريطة المحاضرة";
  // a timed final exam: its clock takes the study timer's place
  const examDeadline = state.phase === "final" && state.final?.status === "running" && state.final.deadline ? state.final.deadline : null;
  const openMistakes = state.mistakesOpen ?? 0;
  const newestTutor = lastTutor?.seq ?? 0;
  const sessionTools = (
    <>
      {examDeadline ? (
        <ExamClock deadline={examDeadline} skewMs={skew} onTimeUp={() => void act("finish_final")} />
      ) : (
        <FocusTimer focus={focus} skewMs={skew} onChange={changeFocus} onFocusCompleted={focusDone} />
      )}
      {state.phase !== "final" && (
        <Button variant="quiet" size="sm" onClick={() => setNotebookOpen(true)} className="relative px-2 sm:px-3">
          <NotebookPen aria-hidden /> <span className="hidden sm:inline">أخطائي</span>
          <span className="sr-only">{`دفتر أخطائي${openMistakes ? ` — ${openMistakes} مفتوحة` : ""}`}</span>
          {openMistakes > 0 && (
            <span className="nums absolute -top-1 -end-1 min-w-4 rounded-full bg-warning-ink px-1 text-center text-caption leading-4 font-bold text-surface" aria-hidden>
              {openMistakes}
            </span>
          )}
        </Button>
      )}
      <Button
        variant="quiet"
        size="sm"
        aria-pressed={board}
        onClick={() => setBoard(!board)}
        className="px-2 aria-pressed:bg-info-soft aria-pressed:text-info-ink sm:px-3"
      >
        <Presentation aria-hidden /> <span className="hidden sm:inline">السبورة</span>
        <span className="sr-only sm:hidden">وضع السبورة</span>
      </Button>
      <Button variant="quiet" size="sm" onClick={() => setPaused(true)} className="hidden sm:inline-flex">
        <PauseCircle aria-hidden /> إيقاف مؤقت
      </Button>
    </>
  );
  // phones: what the course bar has no room for lives in the course drawer
  const drawerTools = (
    <div className="flex flex-wrap items-center gap-2 sm:hidden">
      <Button variant="secondary" size="sm" onClick={() => { setTopicsOpen(false); setPaused(true); }}>
        <PauseCircle aria-hidden /> إيقاف مؤقت
      </Button>
      <ThemeToggle />
    </div>
  );

  return (
    // Focus mode: this page is the whole screen — no app sidebar, top bar or
    // tab bar (lib/nav.ts FOCUS_PATHS). One bar, the course menu, the lesson.
    <div className="h-[100dvh] flex flex-col bg-canvas" dir="rtl">
      <CourseBar
        title={lecture.title}
        subtitle={subtitle}
        progress={total ? mastered / total : 0}
        progressLabel={`أتقنت ${mastered} من ${total}`}
        onExit={onExit}
        outlineOpen={outlineOpen}
        onToggleOutline={() => setOutlineOpen(!outlineOpen)}
        onOpenTopics={() => setTopicsOpen(true)}
        tools={sessionTools}
      />
      {planned && (
        <section aria-label="جلستك من الخطة" className="flex shrink-0 items-center gap-3 border-b border-info-line bg-info-soft px-4 py-2 text-small">
          <p className="min-w-0 flex-1 truncate">
            <span className="font-bold">{planned.title}</span> <span className="text-ink-muted">{planned.durationMinutes} دقيقة</span>
          </p>
          <Button size="sm" onClick={endPlanned}>
            <Check aria-hidden /> خلّصتها
          </Button>
        </section>
      )}
      <div className="flex flex-1 min-h-0">
        {outlineOpen && (
          <CourseOutline
            className="hidden lg:flex"
            lecture={lecture}
            state={state}
            busy={!!busy}
            onGoto={(tid) => void act("goto", { topicId: tid })}
            onFinal={() => void act("final")}
          />
        )}
        <LectureRef.Provider value={lectureRef}>
        <CourseContext.Provider value={course}>
        <main className="flex-1 min-w-0 flex flex-col bg-surface">
        {/* Conversation: one comfortable reading column, centred */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-line"
          aria-live="polite"
        >
        <div
          className={cn(
            "@container mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-10",
            board && "dark board-mode my-3 rounded-card border-4 border-board-frame bg-canvas sm:my-6",
          )}
        >
          {shown.map((m) => (
            <MessageRow
              key={m.seq}
              m={m}
              fox={teacher && !busy && m.seq === newestTutor}
              pendingId={m.seq === lastPendingSeq ? pendingId : null}
              attempt={m.seq === lastPendingSeq ? (state.pending?.attempts ?? 0) : 0}
              busy={!!busy}
              onSlide={setSlide}
              onAnswer={(qid, ans) => void act("answer", { questionId: qid, ...ans })}
              onReport={(qid, reason) => void act("report", { questionId: qid, reason })}
              onDeepDive={(conceptId) => void act("deep_dive", { conceptId })}
            />
          ))}
          {/* an open question is always on screen, wherever it was asked */}
          {pendingId && state.pending && !shown.some((m) => m.seq === lastPendingSeq) && (
            <div className="space-y-3">
              <p className="text-small font-bold text-ink-muted">عندك سؤال مفتوح، كمّله من هنا:</p>
              <TutorBlock
                block={state.pending as Block}
                onSlide={setSlide}
                pendingId={pendingId}
                attempt={state.pending.attempts ?? 0}
                busy={!!busy}
                onAnswer={(qid, ans) => void act("answer", { questionId: qid, ...ans })}
                onReport={(qid, reason) => void act("report", { questionId: qid, reason })}
              />
            </div>
          )}
          {busy && (
            <div className="flex items-end gap-4" role="status">
              <span className="h-28 shrink-0">
                <DeskCanvas tool={BUSY_HANDS[busy] ?? "write"} done={0} size={104} />
              </span>
              <span className="pb-2 text-body font-semibold">{BUSY_LABEL[busy] ?? "لحظة…"}</span>
            </div>
          )}
          {failed && (
            <div className="flex flex-wrap items-center gap-3 rounded-card border border-danger-line bg-danger-soft px-4 py-3 text-small" role="alert">
              <span className="flex-1">{failed.message}</span>
              <Button variant="bare" type="button" onClick={() => (failed.retry ? void act(failed.retry.action, failed.retry.payload) : setFailed(null))} className="h-8 px-3 rounded-control border border-danger-line bg-danger-soft text-danger-ink text-small font-bold">
                {failed.retry ? "حاول مرة أخرى" : "حسناً"}
              </Button>
            </div>
          )}
        </div>
        </div>

        {/* Next steps + ask anything — aligned with the lesson column */}
        <div className="shrink-0 border-t border-line bg-surface">
        <div className="relative mx-auto w-full max-w-4xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 space-y-2 sm:px-8">
          {actions.length > 0 && !busy && (
            <div className="flex flex-wrap gap-2">
              {pendingId && (retry || !questionSeen) && (
                <Button
                  variant="primary"
                  size="sm"
                  className="h-10"
                  onClick={() => {
                    questionRow()?.scrollIntoView({ block: "start", behavior: "smooth" });
                    questionRow()?.querySelector<HTMLElement>('[role="radio"][tabindex="0"], textarea, input')?.focus({ preventScroll: true });
                  }}
                >
                  <ArrowDown aria-hidden /> {retry ? "جرّب مرة ثانية" : "جاهز للسؤال؟"}
                </Button>
              )}
              {actions.map((a, i) => (
                <Button variant="bare"
                  key={a.id + i}
                  type="button"
                  onClick={() => onAction(a)}
                  className={cn(
                    "h-10 px-4 rounded-control text-small font-bold transition-colors",
                    i === 0 && !pendingId ? "bg-brand text-on-brand hover:bg-brand-hover" : "border border-line-strong hover:border-info-line hover:text-info-ink",
                  )}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          )}
          {/* «مراجعة اليوم» has questions from another lecture too */}
          {nextReview && !busy && state.phase !== "review" && state.phase !== "final" && !state.reviewDue.length && (
            <Button size="sm" className="h-auto min-h-11 max-w-full whitespace-normal py-2 text-start" onClick={() => router.push(`/tutor?lecture=${encodeURIComponent(nextReview.id)}&review=1`)}>
              <RotateCcw aria-hidden /> كمّل مراجعة اليوم: {nextReview.title}
            </Button>
          )}
          {state.phase === "done" && !busy && (
            <Button variant="bare" type="button" onClick={() => setResetOpen(true)} className="text-small text-ink-muted hover:text-ink inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden /> ابدأ المحاضرة من جديد
            </Button>
          )}
          <AskBar
            scope={scrollRef}
            disabled={state.phase === "final"}
            busy={!!busy}
            onAsk={(text, quotes) => void act("ask", quotes.length ? { text, quotes } : { text })}
          />
        </div>
        </div>
        </main>
        </CourseContext.Provider>
        </LectureRef.Provider>
      </div>

      {topicsOpen && (
        <TopicPanel
          open={topicsOpen}
          onClose={() => setTopicsOpen(false)}
          lecture={lecture}
          state={state}
          busy={!!busy}
          onGoto={(tid) => {
            setTopicsOpen(false);
            void act("goto", { topicId: tid });
          }}
          onReview={() => {
            setTopicsOpen(false);
            void act("review");
          }}
          tools={drawerTools}
        />
      )}
      {notebookOpen && (
        <MistakesDialog lectureId={id} open={notebookOpen} busy={!!busy} onClose={() => setNotebookOpen(false)} onPractice={() => void act("practice_mistakes")} onSlide={setSlide} />
      )}
      {slide !== null && <SlideViewer lecture={lecture} page={slide} onPageChange={setSlide} onClose={() => setSlide(null)} />}
      <Dialog open={paused} onOpenChange={(open) => !open && resume()}>
        <DialogContent showCloseButton={false} initialFocus={resumeButton} dir="rtl" className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 items-center justify-center rounded-none border-0 bg-surface p-6 sm:max-w-none">
          <div className="max-w-sm text-center space-y-4">
            <PauseCircle className="w-12 h-12 text-info-ink mx-auto" aria-hidden />
            <DialogTitle className="text-heading font-bold">الجلسة متوقفة</DialogTitle>
            <DialogDescription className="text-small text-ink-muted leading-7">تقدّمك محفوظ بعد كل خطوة. ترجع متى ما حبيت، من هذا الجهاز أو غيره، وتكمل من نفس النقطة.</DialogDescription>
            <div className="flex flex-col gap-2">
              <Button ref={resumeButton} variant="primary" onClick={resume}>
                <PlayCircle aria-hidden /> استكمال
              </Button>
              <Button onClick={onExit}>الخروج إلى محاضراتي</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <PauseTimerWhenPaused paused={paused} focus={focus} skew={skew} onChange={changeFocus} />
      {resetOpen && (
        <ConfirmDialog
          open={resetOpen}
          onOpenChange={setResetOpen}
          title="البدء من جديد"
          description="سيُمسح تقدّمك في هذه المحاضرة (الإتقان والاختبارات) ونبدأ من خريطة المحاضرة. تحليل الملف يبقى ولا يُخصم رصيد."
          confirmLabel="ابدأ من جديد"
          destructive
          onConfirm={async () => {
            try {
              const s = await resetLecture(id);
              setSession(s);
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "تعذّر البدء من جديد.");
            }
          }}
        />
      )}
    </div>
  );
}

/** Pausing the session also pauses a running focus timer. */
function PauseTimerWhenPaused({ paused, focus, skew, onChange }: { paused: boolean; focus: FocusState; skew: number; onChange: (f: FocusState) => void }) {
  const did = useRef(false);
  useEffect(() => {
    if (paused && !did.current && focus.mode !== "idle" && !focus.pausedAt) {
      did.current = true;
      onChange({ ...focus, pausedAt: new Date(Date.now() + skew).toISOString() });
    }
    if (!paused) did.current = false;
  }, [paused, focus, skew, onChange]);
  return null;
}

function lastSeqWithQuestion(messages: TutorMessage[], qid: string): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].blocks.some((b) => b.type === "question" && b.question?.id === qid)) return messages[i].seq;
  }
  return -1;
}

function MessageRow({
  m,
  fox,
  pendingId,
  attempt,
  busy,
  onSlide,
  onAnswer,
  onReport,
  onDeepDive,
}: {
  m: TutorMessage;
  /** The newest thing said: if it is a verdict, he is there for it. */
  fox: boolean;
  pendingId: string | null;
  attempt: number;
  busy: boolean;
  onSlide: (p: number) => void;
  onAnswer: (qid: string, a: AnswerPayload) => void;
  onReport: (qid: string, reason: ReportReason) => void;
  onDeepDive: (conceptId: string) => void;
}) {
  if (m.role === "student") {
    return (
      <div data-seq={m.seq} className="flex justify-start flex-row-reverse">
        <div className="max-w-[85%] space-y-1.5">{m.blocks.map((b, i) => <StudentBlock key={i} block={b} />)}</div>
      </div>
    );
  }
  return (
    <div data-seq={m.seq} className="min-w-0 space-y-4">
      {m.blocks.map((b, i) => (
        <TutorBlock key={i} block={b} fox={fox} onSlide={onSlide} pendingId={pendingId} attempt={attempt} busy={busy} onAnswer={onAnswer} onReport={onReport} onDeepDive={onDeepDive} />
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="ds-page min-h-screen bg-canvas text-ink" dir="rtl">
      <Navbar />
      <main className="container mx-auto pt-24 px-4">{children}</main>
    </div>
  );
}
