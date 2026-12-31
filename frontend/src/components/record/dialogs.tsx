"use client";

/** What opens from the picture on «معدّلي»: the hours, and the target. */
import { useId, useMemo, useState, type ReactElement } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { count } from "@/lib/format-date";
import type { Standing } from "@/lib/reach";
import { extractYearKey } from "@/lib/transcript-utils";
import { useGraduationProgress } from "@/lib/use-graduation";
import { cn } from "@/lib/utils";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";

// Only inside the dialogs: loaded when one opens.
const GraduationSummary = dynamic(() => import("@/components/dashboard/graduation-card").then((m) => m.GraduationSummary), { ssr: false });
const RecentCourseRow = dynamic(() => import("@/components/dashboard/recent-course-row").then((m) => m.RecentCourseRow), { ssr: false });
const TargetForm = dynamic(() => import("@/components/dashboard/target-gpa").then((m) => m.TargetForm), { ssr: false });

/** The plan's hours, asked for where they are missed. The record does not print them. */
export function PlanHoursForm({ onPicture = false, className }: { onPicture?: boolean; className?: string }) {
  const setBasic = useProfileStore((s) => s.setBasic);
  const id = useId();
  const [draft, setDraft] = useState("");
  const hours = Number(draft);
  const ok = Number.isInteger(hours) && hours >= 30 && hours <= 300;
  return (
    <form
      className={cn("flex flex-wrap items-end gap-2", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) setBasic({ totalPlanHours: hours });
      }}
    >
      <label htmlFor={id} className="block text-small">
        ساعات خطتك
        <Input id={id} type="number" inputMode="numeric" min={30} max={300} placeholder="132" value={draft} onChange={(e) => setDraft(e.target.value)} className={cn("nums mt-1 block w-24", onPicture && "border-white/60 bg-white text-[#17152b] placeholder:text-[#6b6880] dark:bg-white")} />
      </label>
      <Button type="submit" variant={onPicture ? "picture" : "primary"} disabled={!ok}>احفظ</Button>
      <p className={cn("w-full text-caption", onPicture ? "text-white/90" : "text-ink-muted")}>تلقاها في خطة تخصصك بموقع الجامعة.</p>
    </form>
  );
}

export function HoursDialog({ standing, trigger }: { standing: Standing; trigger: ReactElement }) {
  const graduation = useGraduationProgress();
  const courses = useTranscriptStore((s) => s.completedCourses);
  const recent = useMemo(
    () => courses.filter((c) => !!c.grade).sort((a, b) => extractYearKey(b.semester || "") - extractYearKey(a.semester || "")).slice(0, 10),
    [courses],
  );
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[88vh] overflow-y-auto border-line !bg-surface text-ink sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-heading font-bold">تقدم الساعات</DialogTitle>
          <DialogDescription className="text-ink-muted">كم خلّصت من خطتك، وآخر المواد.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 py-3">
          {graduation ? <GraduationSummary p={graduation} /> : <PlanHoursForm />}
          {standing.graded > standing.done && standing.done > 0 && (
            <p className="text-small text-ink-muted">معدلك محسوب على {count(standing.graded, "ساعة", "ساعات", "ساعتين")}، لأن المواد اللي رسبت فيها أو أعدتها تدخل فيه.</p>
          )}
          <div className="min-w-0 space-y-2">
            <div className="flex items-baseline justify-between text-caption text-ink-muted">
              <span className="font-bold">آخر المواد المنجزة</span>
              <span className="nums">{recent.length} من {courses.length}</span>
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {recent.length === 0 ? <p className="py-6 text-center text-small text-ink-muted">ما فيه مواد منجزة للحين.</p> : recent.map((c, i) => <RecentCourseRow key={`${c.code}-${i}`} course={c} />)}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TargetDialog({ standing, target, trigger }: { standing: Standing; target: number; trigger: ReactElement }) {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="border-line !bg-surface text-ink sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-heading font-bold">هدفك</DialogTitle>
          <DialogDescription className="text-ink-muted">المعدل اللي تبي تتخرج فيه. اكتبه وشوف وش يحتاج قبل ما تحفظه.</DialogDescription>
        </DialogHeader>
        <TargetForm standing={standing} target={target} />
      </DialogContent>
    </Dialog>
  );
}
