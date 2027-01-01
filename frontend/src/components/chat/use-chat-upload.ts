import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, NETWORK_ERROR_MESSAGE } from "@/lib/api";
import { saveRecord } from "@/lib/record";
import { studyFile } from "@/lib/study-file";
import { toast } from "@/lib/toast";
import { useScheduleStore } from "@/store/scheduleStore";
import type { UploadResult } from "@/lib/chat-upload";
import { count } from "@/lib/format-date";

export type ChatUpload = { file: File } & (
  | { kind: "reading"; schedule: boolean }
  | UploadResult
  /** Record saved; the same file can also verify it for course reviews. */
  | { kind: "verify"; busy: boolean }
);

// Loaded with the first file, not with the page.
const reader = () => import("@/lib/chat-upload");

/**
 * A transcript or timetable given in the chat: read first, saved only when the
 * student agrees. What was read stays out of the saved conversation; only the
 * file's name and the outcome go there, through `onExchange`.
 */
export function useChatUpload(onExchange: (user: string, bot: string, paths: string[]) => void) {
  const [upload, setUpload] = useState<ChatUpload | null>(null);
  const router = useRouter();
  const turn = useRef(0); // a newer file or conversation drops a read in progress

  const clear = useCallback(() => {
    turn.current += 1;
    studyFile.current = null;
    setUpload(null);
  }, []);

  const receive = async (file: File, knownSchedule = false) => {
    const mine = ++turn.current;
    const show = (next: ChatUpload) => {
      if (turn.current !== mine) return;
      // Maybe a lecture: «ذاكر محاضرة» finds it picked, whichever way they go there.
      studyFile.current = next.kind === "unknown" || next.kind === "unsure" ? file : null;
      setUpload(next);
    };
    show({ file, kind: "reading", schedule: knownSchedule });
    try {
      const { readUpload, readSchedule } = await reader();
      const result = knownSchedule
        ? await readSchedule(file)
        : await readUpload(file, () => show({ file, kind: "reading", schedule: true }));
      show({ file, ...result });
    } catch {
      show({ file, kind: "error", message: NETWORK_ERROR_MESSAGE });
    }
  };

  const offerVerification = async (file: File) => {
    const mine = turn.current;
    try {
      const status = (await api.get("/api/community/verification")) as { verified?: boolean };
      if (!status.verified && turn.current === mine) setUpload({ file, kind: "verify", busy: false });
    } catch {
      /* only an offer: the reviews page asks when it is needed */
    }
  };

  const verify = async (file: File) => {
    const mine = turn.current;
    setUpload({ file, kind: "verify", busy: true });
    try {
      const { verifyRecord } = await import("@/components/community/verify-record");
      const out = await verifyRecord(file);
      toast.success(`تم توثيق سجلك: ${count(out.count, "مادة", "مواد", "مادتين")}.`);
      if (turn.current === mine) clear();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر توثيق السجل");
      if (turn.current === mine) setUpload({ file, kind: "verify", busy: false });
    }
  };

  /** The file is a lecture: go and study it, with the file. */
  const study = (typed?: string) => {
    if (!upload) return;
    const { file } = upload;
    clear();
    studyFile.current = file;
    onExchange(
      `أرفقت ملف: ${file.name}${typed ? `\n${typed}` : ""}`,
      "نقلت لك الملف لصفحة «ذاكر محاضرة». اختر هناك: درس خطوة بخطوة، أو مراجعة سريعة.",
      ["/study"],
    );
    router.push("/study");
  };

  /** Yes or no to whatever the card is asking, tapped or typed. */
  const answer = async (yes: boolean, typed?: string) => {
    if (!upload) return;
    const { file } = upload;
    if (upload.kind === "unsure" && yes) return receive(file, true);
    if (upload.kind === "unsure") return setUpload({ file, kind: "unknown" });
    if (upload.kind === "unknown" && yes) return study(typed);
    if (upload.kind === "verify" && yes) return verify(file);
    if (upload.kind !== "record" && upload.kind !== "schedule") return clear();

    const { recordSavedText, scheduleSavedText } = await reader();
    const isRecord = upload.kind === "record";
    let bot = `تمام، ما غيّرت شي في ${isRecord ? "سجلك" : "جدولك"}.`;
    let paths: string[] = [];
    if (yes && upload.kind === "record") {
      saveRecord(upload.record);
      bot = recordSavedText(upload.record);
      paths = ["/record", "/transcript"];
    } else if (yes && upload.kind === "schedule") {
      useScheduleStore.getState().setSchedule(upload.slots);
      bot = scheduleSavedText(upload.slots);
      paths = ["/schedule", "/time"];
    }
    clear();
    onExchange(`أرفقت ${isRecord ? "سجلي الأكاديمي" : "جدول محاضراتي"}: ${file.name}${typed ? `\n${typed}` : ""}`, bot, paths);
    if (yes && isRecord) void offerVerification(file);
  };

  /** True when the typed text was only an answer to the card's question. */
  const answerTyped = async (text: string): Promise<boolean> => {
    if (!upload || !["record", "schedule", "unsure", "unknown", "verify"].includes(upload.kind)) return false;
    const { typedAnswer, asksToStudy } = await reader();
    if ((upload.kind === "unsure" || upload.kind === "unknown") && asksToStudy(text)) {
      study(text.trim());
      return true;
    }
    const said = typedAnswer(text);
    if (said) void answer(said === "yes", text.trim());
    return said !== null;
  };

  return { upload, receive, answer, study, answerTyped, clear };
}
