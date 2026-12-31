"use client";

/**
 * An empty chat: the student's day in a sentence and what is worth asking now
 * (lib/chat-opening.ts), not the same six questions for everyone. With nothing
 * known yet there is one thing to do: give him the file he reads it from.
 */
import { Paperclip } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { situation } from "@/components/companion/situation";
import { Button } from "@/components/ds/button";
import { FennecHome } from "@/components/fennec/home";
import { openers } from "@/lib/chat-opening";
import { brief } from "@/lib/companion";
import { useHydrated } from "@/lib/use-hydrated";
import { useAttendanceStore } from "@/store/attendanceStore";
import { useExamsStore } from "@/store/examsStore";
import { usePlanStore } from "@/store/planStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

export function ChatOpening({ onAsk, onPick }: { onAsk: (question: string) => void; onPick: () => void }) {
  const mounted = useHydrated();
  const { loading } = useAuth();
  // situation() reads the stores itself; these say when to read again
  usePlanStore((s) => s.plan);
  useAttendanceStore((s) => s.courses);
  useExamsStore((s) => s.exams);
  useScheduleStore((s) => s.schedule);
  useTranscriptStore((s) => s.lastUpdated);
  if (!mounted) return null;

  const now = situation("/chat", !loading);
  const missing = !now.ready ? null : !now.hasRecord && !now.hasSchedule ? "أرسل لي سجلك أو جدولك (PDF)" : !now.hasRecord ? "أرسل لي سجلك الأكاديمي (PDF)" : !now.hasSchedule ? "أرسل لي جدول محاضراتك (PDF)" : null;
  const questions = openers(now);
  return (
    <div className="my-auto space-y-5 py-6 text-center">
      {/* he waits, and his ears go up when the question starts */}
      <div className="relative mx-auto h-28 w-60 [@media(max-height:700px)]:hidden">
        <FennecHome from={0.45} to={0.55} />
      </div>
      <p className="mx-auto max-w-lg text-heading font-bold text-balance">{brief(now)}</p>
      {(missing || questions.length > 0) && (
        <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2" role="group" aria-label="ابدأ من هنا">
          {missing && (
            <Button variant={questions.length ? "secondary" : "primary"} onClick={onPick} className="h-auto min-h-11 whitespace-normal rounded-full py-2 text-small">
              <Paperclip aria-hidden /> {missing}
            </Button>
          )}
          {questions.map((q) => (
            <Button key={q} onClick={() => onAsk(q)} className="h-auto min-h-11 whitespace-normal rounded-full py-2 text-start text-small font-medium">
              {q}
            </Button>
          ))}
        </div>
      )}
      <p className="text-small text-ink-muted">أقدر أسجّل غيابك، أضيف اختبارك، وأنقل جلساتك. اكتبها لي بكلامك.</p>
    </div>
  );
}
