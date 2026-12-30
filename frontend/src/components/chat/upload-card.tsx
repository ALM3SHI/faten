"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileText, Loader2, Sparkles, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ds/button";
import { count } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { ChatUpload } from "@/components/chat/use-chat-upload";
import { recordWarning, slotsByDay, type UploadResult } from "@/lib/chat-upload";
import { useProfileStore } from "@/store/profileStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

interface UploadCardProps {
  upload: ChatUpload;
  /** فطن is writing a reply: the answer waits, so neither overwrites the other. */
  busy: boolean;
  /** Yes or no to the question on the card. */
  onAnswer: (yes: boolean) => void;
  onPickAnother: () => void;
  /** The file is a lecture: study it. */
  onStudy: () => void;
}

/** The file as the student's message, and فطن's answer to it under it. */
export function UploadCard({ upload, busy, onAnswer, onPickAnother, onStudy }: UploadCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [upload.kind]);

  return (
    <div ref={ref} className="flex scroll-mb-32 flex-col gap-5">
      {/* Once saved, the file is already in the conversation above. */}
      <div className={cn("flex w-full flex-row-reverse items-start gap-3", upload.kind === "verify" && "hidden")}>
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-info-line bg-info-soft text-info-ink" aria-hidden>
          <UserIcon className="size-4" />
        </div>
        <div className="flex max-w-[85%] items-center gap-2 rounded-card rounded-tr-sm bg-brand px-4 py-3 text-body text-on-brand sm:max-w-[75%]">
          <FileText className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words" dir="auto">{upload.file.name}</span>
        </div>
      </div>

      <div className="flex w-full items-start gap-3">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand" aria-hidden>
          <Sparkles className="size-4" />
        </div>
        <section
          aria-label="الملف اللي أرسلته"
          aria-live="polite"
          className="flex min-w-0 max-w-[85%] flex-col gap-3 rounded-card rounded-tl-sm border border-line bg-surface px-4 py-3 text-start text-body text-ink shadow-card sm:max-w-[75%]"
        >
          <Answer upload={upload} busy={busy} onAnswer={onAnswer} onPickAnother={onPickAnother} onStudy={onStudy} />
        </section>
      </div>
    </div>
  );
}

function Answer({ upload, busy, onAnswer, onPickAnother, onStudy }: UploadCardProps) {
  switch (upload.kind) {
    case "reading":
      return (
        <p className="flex items-center gap-2">
          <Loader2 className="size-4 shrink-0 animate-spin text-brand motion-reduce:animate-none" aria-hidden />
          {upload.schedule ? "هذا جدول محاضراتك. أقرأ الأوقات الحين، وممكن ياخذ دقيقة…" : "أقرأ الملف…"}
        </p>
      );
    case "record":
      return <RecordAnswer record={upload.record} busy={busy} onAnswer={onAnswer} />;
    case "schedule":
      return <ScheduleAnswer slots={upload.slots} busy={busy} onAnswer={onAnswer} />;
    case "unsure":
      return (
        <>
          <p>ما عرفت وش هذا الملف. هو جدول محاضراتك؟ إذا إيه، يقرأ الذكاء الاصطناعي أوقاته على الخادم.</p>
          <Actions>
            <Button variant="primary" onClick={() => onAnswer(true)}>إيه، هذا جدولي</Button>
            <Button disabled={busy} onClick={onStudy}>لا، هذي محاضرة</Button>
          </Actions>
        </>
      );
    case "unknown":
      return (
        <>
          <p>ما لقيت في الملف سجل أكاديمي ولا جدول محاضرات. لو هي محاضرة، تبغاني أشرحها لك في «ذاكر»؟ أنقل لك الملف معك.</p>
          <Actions>
            <Button variant="primary" disabled={busy} onClick={onStudy}>إيه، اشرحها لي</Button>
            <Button onClick={onPickAnother}>اختر ملف ثاني</Button>
          </Actions>
        </>
      );
    case "error":
      return (
        <>
          <p>{upload.message}</p>
          <Actions>
            <Button variant="primary" onClick={onPickAnother}>اختر ملف ثاني</Button>
            <Button onClick={() => onAnswer(false)}>إغلاق</Button>
          </Actions>
        </>
      );
    case "verify":
      return (
        <>
          <p>باقي شي واحد اختياري: أوثّق سجلك من نفس الملف، عشان تقدر تقيّم المواد اللي درستها؟</p>
          <p className="text-small text-ink-muted">يقرأ الخادم رموز المواد فقط. ما نحفظ الملف ولا نرسله للذكاء الاصطناعي، ورقمك الجامعي ينحفظ مشفّر.</p>
          <YesNo yes="وثّقه" no="مو الحين" loading={upload.busy} onAnswer={onAnswer} />
        </>
      );
  }
}

function Actions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

function YesNo({ yes, no = "لا", busy, loading, onAnswer }: { yes: string; no?: string; busy?: boolean; loading?: boolean; onAnswer: (yes: boolean) => void }) {
  return (
    <Actions>
      <Button variant="primary" disabled={busy} loading={loading} onClick={() => onAnswer(true)}>{yes}</Button>
      <Button disabled={busy || loading} onClick={() => onAnswer(false)}>{no}</Button>
    </Actions>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-control border border-warning-line bg-warning-soft px-3 py-2 text-small text-warning-ink">
      <AlertTriangle className="mt-1 size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

type Of<K extends UploadResult["kind"]> = Extract<UploadResult, { kind: K }>;

function RecordAnswer({ record, busy, onAnswer }: { record: Of<"record">["record"]; busy: boolean; onAnswer: (yes: boolean) => void }) {
  // Compared with what was saved when the card appeared, not after saving.
  const [warning] = useState(() =>
    recordWarning(record, useTranscriptStore.getState(), useProfileStore.getState().basic.studentId),
  );
  const [replaces] = useState(() => useTranscriptStore.getState().completedCourses.length > 0);
  const facts: [string, string | null][] = [
    ["الاسم", record.name || record.nameEn],
    ["الرقم الجامعي", record.studentId],
    ["التخصص", record.major || record.majorEn],
    ["المعدل التراكمي", record.gpa ? record.gpa.toFixed(2) : null],
    ["المواد المكتملة", String(record.completedCourses.length)],
    ["مواد هذا الفصل", record.registeredCourses.length > 0 ? String(record.registeredCourses.length) : null],
  ];
  return (
    <>
      <p>قريت سجلك الأكاديمي، وهذا اللي لقيته:</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
        {facts.map(([label, value]) =>
          value ? (
            <div key={label} className="contents">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="nums min-w-0 break-words font-semibold">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {warning && <Warning>{warning}</Warning>}
      <p className="font-semibold">
        {replaces ? "تبغاني أثبّته بدل سجلك المحفوظ، ويقرأ منه الموقع كله؟" : "تبغاني أثبّت هذا السجل، ويقرأ منه الموقع كله؟"}
      </p>
      <YesNo yes="إيه، ثبّته" busy={busy} onAnswer={onAnswer} />
    </>
  );
}

function ScheduleAnswer({ slots, busy, onAnswer }: { slots: Of<"schedule">["slots"]; busy: boolean; onAnswer: (yes: boolean) => void }) {
  const [saved] = useState(() => useScheduleStore.getState().schedule.length);
  return (
    <>
      <p>قريت جدولك، ولقيت {count(slots.length, "محاضرة", "محاضرات")} في الأسبوع. راجع الأوقات:</p>
      <dl className="flex flex-col gap-2 text-small">
        {slotsByDay(slots).map(({ day, slots: list }) => (
          <div key={day}>
            <dt className="font-semibold">{day}</dt>
            {list.map((s, i) => (
              <dd key={i} className="flex flex-wrap justify-between gap-x-4 text-ink-muted">
                <span className="min-w-0 break-words">{s.course_name || s.course_code}{s.type === "عملي" ? " (عملي)" : ""}</span>
                <span className="nums" dir="ltr">{s.start_time}{s.end_time ? `–${s.end_time}` : ""}</span>
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {saved > 0 && <Warning>بيحل محل جدولك المحفوظ ({count(saved, "محاضرة", "محاضرات")}).</Warning>}
      <p className="font-semibold">تبغاني أثبّت هذا الجدول، ويقرأ منه الموقع كله؟</p>
      <YesNo yes="إيه، ثبّته" busy={busy} onAnswer={onAnswer} />
    </>
  );
}
