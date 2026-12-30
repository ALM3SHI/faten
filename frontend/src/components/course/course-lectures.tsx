"use client";

/**
 * The lectures and quick reviews of one course. Files uploaded before they
 * could be linked to a course are offered underneath, to be linked once.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button, buttonClass } from "@/components/ds/button";
import { SectionHeader } from "@/components/ds/layout";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ds/states";
import { LectureRow, PackRow } from "@/components/study/file-rows";
import { courseKey, packsOf, type Course } from "@/lib/courses";
import { toast } from "@/lib/toast";
import { listStudy, setLectureCourse, type LectureSummary } from "@/lib/tutor";
import { useStudyStore } from "@/store/studyStore";

export function CourseLectures({ course }: { course: Course }) {
  const router = useRouter();
  const packs = useStudyStore((s) => s.packs);
  const setPackCourse = useStudyStore((s) => s.setPackCourse);
  const [lectures, setLectures] = useState<LectureSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listStudy().then(
        (d) => {
          setLectures(d.lectures);
          setError(null);
        },
        (e) => setError(e instanceof Error ? e.message : "تعذّر تحميل محاضراتك."),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const link = async (l: LectureSummary, code: string | null) => {
    const before = l.courseCode ?? null;
    const put = (c: string | null) => setLectures((xs) => (xs ?? []).map((x) => (x.id === l.id ? { ...x, courseCode: c } : x)));
    put(code);
    try {
      await setLectureCourse(l.id, code);
    } catch (e) {
      put(before);
      toast.error(e instanceof Error ? e.message : "تعذّر ربط المحاضرة بالمادة.");
    }
  };

  const mine = (lectures ?? []).filter((l) => courseKey(l.courseCode) === course.key);
  const myPacks = packsOf(course, packs, mine.map((l) => l.id));
  const loose = (lectures ?? []).filter((l) => !l.courseCode);
  const loosePacks = packs.filter((p) => !p.courseCode && !myPacks.includes(p) && !(lectures ?? []).some((l) => l.id === p.lectureId && l.courseCode));
  const study = `/study?course=${encodeURIComponent(course.key)}`;
  const none = lectures !== null && mine.length === 0 && myPacks.length === 0;

  return (
    <section aria-label="المحاضرات" className="space-y-3">
      <SectionHeader
        title="المحاضرات"
        action={
          !none && (
            <Link href={study} prefetch={false} className={buttonClass({ size: "sm" })}>
              <Upload aria-hidden /> ارفع محاضرة
            </Link>
          )
        }
      />
      {lectures === null && !error && (
        <Loading>
          <Skeleton className="h-24 rounded-card" />
        </Loading>
      )}
      {error && <ErrorState text={error} onRetry={() => void load()} />}
      {none && (
        <EmptyState
          mood="listen"
          title="ما رفعت محاضرات لهذه المادة"
          text="ارفع ملف المحاضرة، ونشرحه لك ونختبرك فيه."
          action={
            <Link href={study} prefetch={false} className={buttonClass({ variant: "primary" })}>
              <Upload aria-hidden /> ارفع محاضرة
            </Link>
          }
        />
      )}
      {(mine.length > 0 || myPacks.length > 0) && (
        <ul className="space-y-2">
          {mine.map((l) => (
            <LectureRow key={l.id} lecture={l} onCourse={(c) => void link(l, c)} />
          ))}
          {myPacks.map((p) => (
            <PackRow key={p.id} pack={p} course={course.key} onOpen={() => router.push(`/study?pack=${encodeURIComponent(p.id)}`)} onCourse={(c) => setPackCourse(p.id, c)} />
          ))}
        </ul>
      )}
      {loose.length + loosePacks.length > 0 && (
        <details className="rounded-card border border-line p-4">
          <summary className="cursor-pointer text-small font-bold">ملفات ما حدّدت مادتها ({loose.length + loosePacks.length})</summary>
          <ul className="mt-3 divide-y divide-line">
            {[
              ...loose.map((l) => ({ id: l.id, title: l.title, add: () => void link(l, course.key) })),
              ...loosePacks.map((p) => ({ id: p.id, title: p.title, add: () => setPackCourse(p.id, course.key) })),
            ].map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate text-small" dir="auto">{f.title}</span>
                <Button size="sm" onClick={f.add} aria-label={`أضف ${f.title} للمادة`}>أضفها للمادة</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
