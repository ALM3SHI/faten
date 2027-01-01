"use client";

/**
 * «محاكي المعدل» (/gpa): what will this term do to my GPA?
 *
 * The courses start with no grade, counted at the GPA of today, so the answer
 * starts from no change and every press moves it. Under them the same picture
 * as «معدّلي» goes on from the end of the term. All the sums are in
 * lib/reach.ts; nothing here is saved.
 */
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ds/button";
import { PAGE } from "@/components/ds/page";
import { EmptyTranscriptState } from "@/components/gpa/empty-state";
import { MockCourseRow, RegisteredCourseRow, SimulatorSection, type SimRow } from "@/components/gpa/simulator";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { count } from "@/lib/format-date";
import { GRADE_POINTS, type SelectableGrade } from "@/lib/grade-scale";
import { afterTerm } from "@/lib/reach";
import { isPassed } from "@/lib/record-status";
import { DEFAULT_COURSE_CREDITS, buildCreditsResolver } from "@/lib/transcript-utils";
import { useStanding } from "@/lib/use-graduation";
import { feel } from "@/store/fennecStore";
import { useProfileStore } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";

// the picture is under the courses: it comes after them
const GpaReach = dynamic(() => import("@/components/look/gpa-reach").then((m) => m.GpaReach), { ssr: false });

interface MockCourse {
  id: string;
  name: string;
  credits: number;
  grade: SelectableGrade | null;
}

export default function GPAPage() {
  const completed = useTranscriptStore((s) => s.completedCourses);
  const current = useTranscriptStore((s) => s.currentCourses);
  const target = useProfileStore((s) => s.goals.targetGpa) || 0;
  const { standing, terms } = useStanding();
  const [picked, setPicked] = useState<Record<string, SelectableGrade>>({});
  const [mocks, setMocks] = useState<MockCourse[]>([]);

  const rows = useMemo<SimRow[]>(() => {
    const credits = buildCreditsResolver(completed);
    return [
      ...current.map((c): SimRow => ({ key: c.code, code: c.code, name: c.nameAr || c.nameEn || c.code, credits: credits(c.creditHours, c.code), grade: picked[c.code] ?? null, origin: "registered" })),
      ...mocks.map((m): SimRow => ({ key: m.id, code: m.id, name: m.name, credits: m.credits, grade: m.grade, origin: "mock" })),
    ];
  }, [completed, current, picked, mocks]);

  const { tried, low, high } = useMemo(() => {
    const passed = new Set(completed.filter((c) => isPassed(c.grade)).map((c) => c.code));
    const end = (points: (r: SimRow) => number | null) => afterTerm(standing, rows.map((r) => ({ code: r.code, credits: r.credits, points: points(r) })), passed);
    return { tried: end((r) => (r.grade ? GRADE_POINTS[r.grade] : null)), low: end(() => 0).gpa, high: end(() => 4).gpa };
  }, [completed, standing, rows]);

  const hours = rows.reduce((n, r) => n + r.credits, 0);
  const touched = rows.some((r) => r.grade !== null);
  const choose = (before: SelectableGrade | null, grade: SelectableGrade) => {
    const change = (GRADE_POINTS[grade] ?? 0) - (before ? (GRADE_POINTS[before] ?? 0) : standing.gpa);
    if (change) feel(change > 0 ? "happy" : "worried", { ms: 1400 });
  };
  const changeMock = (id: string, change: Partial<MockCourse>) => setMocks((all) => all.map((m) => (m.id === id ? { ...m, ...change } : m)));

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className={PAGE}>
        <SectionTabs className="mb-4" />
        <div className="space-y-6">
          <h1 className="text-title font-extrabold">محاكي المعدل</h1>
          {completed.length === 0 && current.length === 0 ? (
            <EmptyTranscriptState />
          ) : (
            <>
              <SimulatorSection
                now={standing}
                tried={tried}
                low={low}
                high={high}
                target={target}
                touched={touched}
                onReset={() => {
                  setPicked({});
                  setMocks((all) => all.map((m) => ({ ...m, grade: null })));
                }}
                subtitle={rows.length === 0 ? "ما عندك مواد مسجّلة. أضف مادة افتراضية وشوف أثرها." : `${count(rows.length, "مادة", "مواد", "مادتين")}، ${count(hours, "ساعة", "ساعات", "ساعتين")}. اضغط الدرجة اللي تتوقعها، واللي تتركها ما تغيّر معدلك.`}
              >
                {rows.map((row) =>
                  row.origin === "registered" ? (
                    <RegisteredCourseRow
                      key={row.key}
                      row={row}
                      now={standing}
                      tried={tried}
                      onGradeChange={(grade) => {
                        choose(row.grade, grade);
                        setPicked((all) => ({ ...all, [row.code]: grade }));
                      }}
                    />
                  ) : (
                    <MockCourseRow
                      key={row.key}
                      row={row}
                      now={standing}
                      tried={tried}
                      onChange={(change) => {
                        if (change.grade) choose(row.grade, change.grade);
                        changeMock(row.key, change);
                      }}
                      onRemove={() => setMocks((all) => all.filter((m) => m.id !== row.key))}
                    />
                  ),
                )}
                <Button variant="secondary" className="mt-4 w-full" onClick={() => setMocks((all) => [...all, { id: `mock-${Date.now()}-${all.length}`, name: "", credits: DEFAULT_COURSE_CREDITS, grade: null }])}>
                  <Plus aria-hidden /> إضافة مادة افتراضية
                </Button>
              </SimulatorSection>

              <GpaReach standing={standing} terms={terms} target={target} tried={rows.length ? tried : undefined} label={rows.length ? "معدلك بعد هذا الفصل" : undefined} />

              <p className="text-small text-ink-muted">
                المقياس من 4.00: <bdi dir="ltr" className="nums">A+ 4.00 · A 3.75 · B+ 3.50 · B 3.00 · C+ 2.50 · C 2.00 · D+ 1.50 · D 1.00 · F 0</bdi>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
