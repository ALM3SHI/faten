"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CourseList } from "@/components/course/course-list";
import { CourseView } from "@/components/course/course-view";
import { Loading, Skeleton } from "@/components/ds/states";
import { Navbar } from "@/components/navbar";
import { useHydrated } from "@/lib/use-hydrated";
import { PAGE } from "@/components/ds/layout";

/** «موادي» — every course of the student; /course?code=CS2352 is one course with everything that belongs to it. */
export default function CoursePage() {
  return (
    <div className="ds-page min-h-screen bg-canvas text-ink pb-28" dir="rtl">
      <Navbar />
      <main className={PAGE}>
        {/* useSearchParams needs a Suspense boundary in a static export */}
        <Suspense fallback={<Waiting />}>
          <Content />
        </Suspense>
      </main>
    </div>
  );
}

function Content() {
  const code = useSearchParams().get("code");
  // the courses live in this browser's storage: nothing to show until it is read
  if (!useHydrated()) return <Waiting />;
  return code ? <CourseView key={code} code={code} /> : <CourseList />;
}

function Waiting() {
  return (
    <Loading className="space-y-4 pt-2">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-40 rounded-card" />
      <Skeleton className="h-40 rounded-card" />
    </Loading>
  );
}
