"use client";

import { Suspense } from "react";
import { Navbar } from "@/components/navbar";
import { WeekView } from "@/components/time/week-view";
import { PAGE } from "@/components/ds/layout";

/** «وقتي» — the week: study plan, timetable, exams and absences. */
export default function TimePage() {
  return (
    <div className="ds-page min-h-screen bg-canvas pb-28 text-ink">
      <Navbar />
      <main className={PAGE} dir="rtl">
        {/* WeekView reads ?day= (useSearchParams needs a Suspense boundary in a static export) */}
        <Suspense fallback={null}>
          <WeekView />
        </Suspense>
      </main>
    </div>
  );
}
