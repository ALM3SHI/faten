"use client";

import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload, FileText, CheckCircle2, AlertCircle, BarChart3, ArrowLeft, Sparkles, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchWithAuth } from "@/lib/api";
import { parseTranscriptPDF, type ParsedTranscript } from "@/lib/transcript-parser";
import { assessRecord } from "@/lib/record-status";
import { RecordStatusNote } from "@/components/record-status-note";
import { useTranscriptStore } from "@/store/transcriptStore";
import { saveRecord } from "@/lib/record";
import { safeNextPath } from "@/lib/routes";
import { count as countNoun, formatDay } from "@/lib/format-date";
import { FennecFigure } from "@/components/fennec/figure";
import { PAGE } from "@/components/ds/layout";
import { Stage } from "@/components/look/stage";
import { cn } from "@/lib/utils";

// What the UI works with: the parsed transcript + optional AI analysis
// that arrives moments later. `error` is for the local-parse failure
// case (no network involved); `analysisError` is for the AI call.
type RecordView = Pick<
  ParsedTranscript,
  | "name" | "nameEn" | "studentId" | "university" | "major" | "faculty" | "degree" | "gpa" | "earnedHours" | "planHours"
  | "confidence" | "completedCourses" | "registeredCourses"
> &
  Partial<Pick<ParsedTranscript, "majorEn" | "totalPoints" | "semesters" | "attemptedHours">>;

type UIState = (RecordView & {
  /** The full parse of a file just picked; absent when showing the saved record. */
  fresh?: ParsedTranscript;
  analysis?: { strengths: string[]; needs_focus: string[]; recommendations: string[] };
  analysisError?: string;
  // Sprint-4 Bug #2: surfaced when the advisor call hits a Gemini
  // quota / 429. The render branch flips to a manual-entry fallback CTA.
  analysisQuotaHit?: boolean;
  isAnalyzing?: boolean;
}) | { error: string } | null;

/** The record as the university prints it: term after term, the latest first. */
function byTerm<C extends { semester?: string }>(courses: C[]): { term: string; courses: C[] }[] {
  const terms = new Map<string, C[]>();
  for (const c of courses) terms.set(c.semester || "مكتملة", [...(terms.get(c.semester || "مكتملة") ?? []), c]);
  return [...terms].map(([term, list]) => ({ term, courses: list })).reverse();
}

export default function TranscriptParserPage() {
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedData, setParsedData] = useState<UIState>(null);
  const router = useRouter();
  // The student asked to replace the saved record with a newer file.
  const [replacing, setReplacing] = useState(false);
  const record = useTranscriptStore();
  const saved = useMemo<RecordView | null>(
    () => (record.completedCourses.length > 0 ? { ...record, registeredCourses: record.currentCourses } : null),
    [record],
  );
  // A file just parsed wins; otherwise the record already in the account.
  const shown: UIState = parsedData ?? (replacing ? null : saved);
  const isSaved = !!shown && !("error" in shown) && !shown.fresh;

  const pickFile = (picked: File | undefined) => {
    if (picked) setFile(picked);
  };
  const startOver = () => {
    setParsedData(null);
    setFile(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    pickFile(e.target.files?.[0]);
  };

  const analyze = async (view: Exclude<UIState, { error: string } | null>) => {
    setParsedData({ ...view, isAnalyzing: true, analysisError: undefined });
    // Step 2 — Send the clean structured data to the backend advisor.
    // The backend's only job is to produce the strengths / needs_focus /
    // recommendations block. No PDF bytes cross the wire.
    try {
      const response = await fetchWithAuth("/api/transcript/analyze", {
        method: "POST",
        body: JSON.stringify({
          name: view.name,
          nameEn: view.nameEn,
          studentId: view.studentId,
          university: view.university,
          major: view.major,
          majorEn: view.majorEn,
          faculty: view.faculty,
          degree: view.degree,
          gpa: view.gpa,
          earnedHours: view.earnedHours,
          planHours: view.planHours,
          totalPoints: view.totalPoints,
          confidence: view.confidence,
          completedCourses: view.completedCourses,
          registeredCourses: view.registeredCourses,
          semesters: view.semesters,
        }),
        headers: { "Content-Type": "application/json" },
      });

      setParsedData((prev) =>
        prev && !("error" in prev)
          ? { ...prev, analysis: response.analysis, isAnalyzing: false }
          : prev,
      );
    } catch (err: unknown) {
      console.error("Advisor error:", err);
      // Sprint-4 Bug #2: explicitly catch Gemini quota exhaustion and
      // surface a graceful Arabic message + manual-entry fallback,
      // instead of leaving the user staring at a generic "تعذّر".
      const raw = String(err instanceof Error ? err.message : err ?? "");
      const isQuota =
        /429|resource_exhausted|rate.?limit|quota|too many requests/i.test(raw);
      const friendly = isQuota
        ? "الخدمة مضغوطة الحين. تقدر تدخل موادك يدوياً لين تهدأ."
        : raw ||
          "قرينا سجلك، بس ما قدرنا نحلله الحين. كمّل عادي.";
      setParsedData((prev) =>
        prev && !("error" in prev)
          ? {
              ...prev,
              isAnalyzing: false,
              analysisError: friendly,
              analysisQuotaHit: isQuota,
            }
          : prev,
      );
    }
  };

  const parseTranscript = async () => {
    if (!file) return;

    setIsParsing(true);
    try {
      // Step 1 — Local parse via pdfjs. Deterministic, fast, accurate.
      const parsed = await parseTranscriptPDF(file);

      // Show extraction results immediately so the user sees the courses
      // appear within a second, even before the AI advisory finishes.
      setIsParsing(false);
      void analyze({ ...parsed, fresh: parsed });
    } catch (error: unknown) {
      console.error("Local parsing error:", error);
      setIsParsing(false);
      setParsedData({
        error:
          (error instanceof Error && error.message) ||
          "تعذّر قراءة ملف PDF. تأكد من أنه سجل أكاديمي صالح وليس صورة ممسوحة.",
      });
    }
  };

  const saveAndContinue = () => {
    if (!parsedData || "error" in parsedData || !parsedData.fresh) return;
    // Record + profile together → PATCH /api/workspace (lib/record.ts).
    saveRecord(parsedData.fresh);
    router.push(safeNextPath(new URLSearchParams(window.location.search).get("next")));
  };

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink pb-20">
      <Navbar />
      <main className={cn(PAGE, "space-y-6")}>
        <div className="space-y-4">
          <SectionTabs />
          <Stage
            art="transcript"
            title="السجل الأكاديمي"
            hold="scroll"
            text={
              isSaved
                ? `سجلك محفوظ في حسابك${record.lastUpdated ? `، آخر تحديث ${formatDay(record.lastUpdated)}` : ""}.`
                : "ارفع سجلك من البوابة الأكاديمية (PDF)، ونستخرج منه موادك ودرجاتك."
            }
          />
        </div>

        {!shown && !isParsing ? (
          <Card className="border border-line bg-surface shadow-card border-dashed rounded-card p-12 text-center flex flex-col items-center gap-6 group hover:border-info-line transition-all cursor-pointer relative overflow-hidden" onClick={() => document.getElementById('file-upload')?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}
          >
            <div className="w-24 h-24 rounded-card bg-info-soft flex items-center justify-center group-hover:scale-110 transition-transform">
              <Upload className="w-10 h-10 text-info-ink" />
            </div>
            <div>
              <h2 className="text-heading font-bold mb-2">ارفع سجلك الأكاديمي (PDF)</h2>
              <p className="text-ink-muted max-w-sm mx-auto">
                اسحبه هنا أو اضغط لاختياره من جهازك.
              </p>
            </div>
            <input type="file" id="file-upload" className="hidden" accept=".pdf" onChange={handleFileChange} />
            {file && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-control bg-surface-sunken border border-line animate-in zoom-in-95">
                <FileText className="w-4 h-4 text-info-ink" />
                <span className="text-small font-medium">{file.name}</span>
                <Button onClick={(e) => { e.stopPropagation(); void parseTranscript(); }} className="mr-4 rounded-control bg-brand hover:bg-brand-hover">اقرأ السجل</Button>
              </div>
            )}
            {saved && (
              <Button variant="outline" onClick={(e) => { e.stopPropagation(); setFile(null); setReplacing(false); }} className="rounded-control">
                رجوع لسجلي المحفوظ
              </Button>
            )}
          </Card>
        ) : isParsing ? (
          <div className="border border-line bg-surface shadow-card rounded-card p-20 text-center flex flex-col items-center gap-8">
            <FennecFigure mood="think" hold="scroll" />
            <div className="space-y-2">
              <h2 className="text-heading font-bold">نقرأ سجلك…</h2>
              <p className="text-ink-muted">نطلّع موادك وتقديراتك ومعدلك. لحظات.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8">
            {/* Local-parse failure */}
            {shown && "error" in shown && (
              <Card className="p-6 border-danger-line bg-danger-soft text-danger-ink rounded-card flex items-center gap-4">
                <AlertCircle className="w-8 h-8 shrink-0" />
                <div>
                  <h4 className="font-bold">ما قدرنا نقرأ الملف</h4>
                  <p className="text-small opacity-90">{shown.error}</p>
                </div>
                <Button onClick={() => startOver()} variant="outline" className="mr-auto rounded-control border-danger-line text-danger-ink">إعادة المحاولة</Button>
              </Card>
            )}

            {/* Successful local parse — render immediately, AI advisory streams in */}
            {shown && !("error" in shown) && (
              <>
                <RecordStatusNote assessment={assessRecord(shown)} />
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="text-small text-ink-muted">المعدل التراكمي</div>
                    <div className="nums text-title font-extrabold text-ink">{shown.gpa?.toFixed(2) || "0.00"}</div>
                  </div>
                  <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="text-small text-ink-muted">الساعات المكتسبة</div>
                    <div className="nums text-title font-extrabold text-ink">{shown.earnedHours ?? "0"}</div>
                  </div>
                  <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="text-small text-ink-muted">{isSaved ? "مواد هذا الفصل" : "الساعات المعتمدة (المسجلة)"}</div>
                    <div className="nums text-title font-extrabold text-ink">{isSaved ? shown.registeredCourses.length : (shown.attemptedHours ?? "---")}</div>
                  </div>
                  <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="text-small text-ink-muted">عدد المواد</div>
                    <div className="nums text-title font-extrabold text-ink">{shown.completedCourses?.length || 0}</div>
                  </div>
                </div>

                <div className={cn("grid gap-4", shown.analysis && "md:grid-cols-2")}>
                  <Card className="rounded-card border border-info-line bg-info-soft p-5 shadow-none sm:p-6">
                    <h3 className="text-heading font-bold mb-4 flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-info-ink" />
                      وش يقول سجلك؟
                      {shown.isAnalyzing && (
                        <Loader2 className="w-4 h-4 text-info-ink animate-spin mr-auto" />
                      )}
                    </h3>

                    {shown.isAnalyzing ? (
                      <p className="text-small text-ink-muted leading-relaxed">
                        نشوف نقاط قوتك واللي يحتاج تركيز…
                      </p>
                    ) : shown.analysisError ? (
                      <div className="space-y-3">
                        <p
                          className={
                            "text-small leading-relaxed " +
                            (shown.analysisQuotaHit
                              ? "text-warning-ink "
                              : "text-danger-ink")
                          }
                        >
                          {shown.analysisError}
                        </p>
                        {shown.analysisQuotaHit && (
                          // Sprint-4 Bug #2 fallback: keep the user
                          // moving — they can still get value from the
                          // manual GPA planner without the AI advisor.
                          <Button
                            onClick={() => router.push("/gpa")}
                            variant="outline"
                            className="rounded-control border border-line bg-surface shadow-card border-warning-line text-warning-ink hover:bg-warning-soft gap-2"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            كمّل يدوياً
                          </Button>
                        )}
                      </div>
                    ) : !shown.analysis ? (
                      <div className="space-y-3">
                        <p className="text-small text-ink-muted leading-relaxed">نحلّل سجلك المحفوظ ونطلع لك نقاط قوتك وما يحتاج تركيز، بدون ما ترفعه مرة ثانية.</p>
                        <Button onClick={() => void analyze(shown)} className="rounded-control bg-brand hover:bg-brand-hover">حلّل سجلي</Button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <span className="text-caption font-bold text-info-ink">نقاط قوتك</span>
                          <div className="flex flex-wrap gap-2">
                            {shown.analysis?.strengths?.map((s, i) => (
                              <Badge key={`strength-${i}`} variant="outline" className="bg-success-soft text-success-ink border-success-line">{s}</Badge>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <span className="text-caption font-bold text-danger-ink">يحتاج تركيز</span>
                          <div className="flex flex-wrap gap-2">
                            {shown.analysis?.needs_focus?.map((w, i) => (
                              <Badge key={`focus-${i}`} variant="outline" className="bg-danger-soft text-danger-ink border-danger-line">{w}</Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </Card>

                  {shown.analysis && (
                  <Card className="rounded-card border border-line bg-surface p-5 shadow-none sm:p-6">
                    <h3 className="text-heading font-bold mb-4 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-success-ink" />
                      توصيات لك
                      {shown.isAnalyzing && (
                        <Loader2 className="w-4 h-4 text-success-ink animate-spin mr-auto" />
                      )}
                    </h3>
                    {shown.isAnalyzing ? (
                      <p className="text-small text-ink-muted">نجهّز التوصيات…</p>
                    ) : shown.analysisError ? (
                      <p className="text-small text-danger-ink">—</p>
                    ) : !shown.analysis ? (
                      <p className="text-small text-ink-muted">تظهر هنا بعد التحليل.</p>
                    ) : (
                      <ul className="space-y-3">
                        {shown.analysis?.recommendations?.map((r, i) => (
                          <li key={`rec-${i}`} className="text-small flex items-start gap-3">
                            <div className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 shrink-0" />
                            {r}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                  )}
                </div>

                <Card className="border border-line bg-surface shadow-card rounded-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 pb-4 sm:px-8">
                    <h3 className="font-bold flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-info-ink" />
                      {isSaved ? "موادك المكتملة" : "المواد اللي لقيناها"}
                      {/* how sure the reading is matters while the student checks it */}
                      {!isSaved && (
                        <Badge variant="outline" className="mr-2 border-success-line bg-success-soft text-success-ink">
                          دقة القراءة {shown.confidence}%
                        </Badge>
                      )}
                    </h3>
                    <div className="flex gap-2">
                      {isSaved ? (
                        <Button variant="outline" size="sm" onClick={() => { startOver(); setReplacing(true); }} className="rounded-control border border-line bg-surface shadow-card">حدّث السجل</Button>
                      ) : (
                        <>
                          <Button variant="outline" size="sm" onClick={() => startOver()} className="rounded-control border border-line bg-surface shadow-card">إلغاء</Button>
                          <Button onClick={saveAndContinue} size="sm" className="rounded-control bg-brand hover:bg-brand-hover">حفظ ومتابعة</Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="px-5 py-2 sm:px-8">
                    <div className="space-y-8">
                      {byTerm(shown.completedCourses).map(({ term, courses }) => (
                        <section key={term} aria-label={term}>
                          <h4 className="mb-3 flex items-baseline justify-between gap-3">
                            <span className="font-bold">{term}</span>
                            <span className="text-caption text-ink-muted">{countNoun(courses.length, "مادة", "مواد", "مادتان")}</span>
                          </h4>
                          <ul className="divide-y divide-line rounded-card border border-line">
                            {/* A retaken course appears once per attempt (same code, other
                                term): the key needs the position, not only the code. */}
                            {courses.map((c, i) => (
                              <li key={`${c.code}-${i}`} className="flex items-center gap-3 px-4 py-3">
                                <div className="min-w-0 flex-1">
                                  <p className="text-small font-bold">{c.nameAr || c.nameEn || c.name}</p>
                                  <p className="text-caption text-ink-muted">
                                    <span dir="ltr">{c.code}</span> · {countNoun(c.creditHours, "ساعة", "ساعات", "ساعتان")}
                                  </p>
                                </div>
                                <span dir="ltr" className="flex size-10 shrink-0 items-center justify-center rounded-control bg-info-soft font-bold text-info-ink">
                                  {c.grade || "—"}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  </div>
                </Card>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
