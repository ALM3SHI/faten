"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button as DsButton } from "@/components/ds/button";
import { useRouter } from "next/navigation";
import { Flag, Loader2, MessageSquareQuote, Search, Star, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { SectionTabs } from "@/components/section-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/auth-provider";
import { VerifyRecordCard } from "@/components/community/verify-record";
import { useTranscriptStore } from "@/store/transcriptStore";
import { api, fetchWithAuth } from "@/lib/api";
import { toast } from "@/lib/toast";
import { count } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { SubjectCover } from "@/components/course/subject-cover";
import { PAGE } from "@/components/ds/page";
import { Stage } from "@/components/look/stage";
import { ErrorState } from "@/components/ds/states";
import dynamic from "next/dynamic";

const ConfirmDialog = dynamic(() => import("@/components/confirm-dialog").then((m) => m.ConfirmDialog), { ssr: false });

// ── Types mirrored from backend/services/community.py ────────────────
type RatingKey = "difficulty" | "workload" | "usefulness";
type Averages = Record<RatingKey, number | null>;

interface CourseSummary {
  code: string;
  name: string | null;
  count: number;
  averages: Averages;
  recommend_pct: number | null;
}

interface Review {
  id: string;
  ratings: Record<RatingKey, number>;
  recommend: boolean;
  tip: string;
  semester: string;
  status: "completed" | "current";
  updatedAt: string;
  mine: boolean;
}

interface CourseDetail extends CourseSummary {
  reviews: Review[];
  my_review: Review | null;
  can_review: boolean;
  my_course_name: string | null;
  /** The server has read this student's transcript PDF (any course). */
  record_verified: boolean;
}

const RATING_LABELS: Record<RatingKey, { label: string; low: string; high: string }> = {
  difficulty: { label: "الصعوبة", low: "سهلة", high: "صعبة جدًا" },
  workload: { label: "الضغط والواجبات", low: "خفيف", high: "ثقيل" },
  usefulness: { label: "الفائدة", low: "قليلة", high: "عالية" },
};

export default function CommunityPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const completed = useTranscriptStore((s) => s.completedCourses);
  const current = useTranscriptStore((s) => s.currentCourses);

  const [query, setQuery] = useState("");
  const [allMine, setAllMine] = useState(false);
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [selected, setSelected] = useState<CourseDetail | null>(null);
  const [loadingCourse, setLoadingCourse] = useState<string | null>(null);
  /** The list, or the course asked for, did not come. */
  const [failed, setFailed] = useState<string | null>(null);

  // Courses from the student's own record — the ones they can review.
  const myCourses = useMemo(() => {
    const seen = new Set<string>();
    return [...current, ...completed]
      .filter((c) => c?.code && !seen.has(c.code) && seen.add(c.code))
      .map((c) => ({ code: c.code, name: c.nameAr || c.name || c.code }));
  }, [completed, current]);

  const loadCourses = useCallback(async (q: string) => {
    try {
      const data = await api.get(`/api/community/courses?q=${encodeURIComponent(q)}`);
      setCourses(data.courses ?? []);
      setFailed(null);
    } catch (e) {
      // not an empty list: «nobody has reviewed» would be untrue
      setFailed(e instanceof Error ? e.message : "تعذّر تحميل المواد");
    }
  }, []);

  const openCourse = useCallback(async (code: string) => {
    setLoadingCourse(code);
    try {
      const data: CourseDetail = await api.get(`/api/community/courses/${encodeURIComponent(code)}`);
      setSelected(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر فتح المادة");
    } finally {
      setLoadingCourse(null);
    }
  }, []);
  /** The open course is in the address: Back closes it, and the page can be sent to a friend. */
  const showCourse = (code: string) => {
    window.history.pushState(null, "", `?course=${encodeURIComponent(code)}`);
    void openCourse(code);
  };

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => loadCourses(query), 300);
    return () => clearTimeout(t);
  }, [user, query, loadCourses]);

  // /community?course=CS2352 (from the course's own page) opens that course.
  useEffect(() => {
    if (!user) return;
    const read = () => {
      const code = new URLSearchParams(window.location.search).get("course");
      if (code) void openCourse(code);
      else setSelected(null);
    };
    const t = setTimeout(read, 0);
    window.addEventListener("popstate", read);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", read);
    };
  }, [user, openCourse]);

  if (!authLoading && !user) {
    return (
      <Shell>
        <Card className="border border-line bg-surface shadow-card rounded-card p-10 text-center space-y-4">
          <p className="text-subheading font-bold">سجّل دخولك لتشاهد تقييمات الطلاب وتشارك تجربتك.</p>
          <Button onClick={() => router.push("/login")} className="rounded-control bg-brand hover:bg-brand-hover">
            تسجيل الدخول
          </Button>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell search={selected ? undefined : { value: query, onChange: setQuery }}>
      {selected ? (
        <CourseView
          course={selected}
          onBack={() => {
            window.history.pushState(null, "", window.location.pathname);
            setSelected(null);
          }}
          onChanged={(c) => {
            setSelected(c);
            loadCourses(query);
          }}
        />
      ) : (
        <div className="space-y-8">
          {myCourses.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-small font-bold text-ink-muted">قيّم موادك وفيد زملاءك</h2>
              <div className="flex flex-wrap gap-2">
                {(allMine ? myCourses : myCourses.slice(0, 6)).map((c) => (
                  <DsButton variant="bare"
                    key={c.code}
                    onClick={() => showCourse(c.code)}
                    className="px-3 py-1.5 rounded-control border border-line bg-surface shadow-card text-small hover:border-info-line transition-colors flex items-center gap-2"
                  >
                    {loadingCourse === c.code && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span className="text-caption text-info-ink">{c.code}</span>
                    <span>{c.name}</span>
                  </DsButton>
                ))}
                {!allMine && myCourses.length > 6 && (
                  <DsButton variant="quiet" size="sm" onClick={() => setAllMine(true)} className="text-info-ink">
                    كل موادك ({myCourses.length})
                  </DsButton>
                )}
              </div>
            </section>
          )}

          {failed ? (
            <ErrorState title="ما قدرنا نجيب التقييمات" text={failed} onRetry={() => void loadCourses(query)} />
          ) : courses === null ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-info-ink" />
            </div>
          ) : courses.length === 0 ? (
            <Card className="border border-line bg-surface shadow-card border-dashed rounded-card p-10 text-center text-ink-muted">
              {query ? "ما فيه تقييمات لهذي المادة للحين." : "ما فيه تقييمات للحين. كن أول واحد يقيّم مادة من موادك."}
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {courses.map((c) => (
                <Card
                  key={c.code}
                  role="button"
                  tabIndex={0}
                  onClick={() => showCourse(c.code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      showCourse(c.code);
                    }
                  }}
                  className="card-key group focus-ring border border-line bg-surface rounded-card p-5 cursor-pointer hover:border-info-line transition-colors space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <SubjectCover name={c.name || ""} code={c.code} className="h-14 w-24 shrink-0 rounded-control" />
                    <div className="min-w-0 flex-1">
                      <p className="text-caption text-info-ink">{c.code}</p>
                      <h3 className="font-bold">{c.name || c.code}</h3>
                    </div>
                    <Badge variant="outline" className="shrink-0">{reviews(c.count)}</Badge>
                  </div>
                  <RatingBars averages={c.averages} />
                  {c.recommend_pct !== null && (
                    <Recommended pct={c.recommend_pct} of={c.count} className="text-small text-ink-muted" />
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </Shell>
  );
}

// ── Layout shell ──────────────────────────────────────────────────────
function Shell({ children, search }: { children: React.ReactNode; /** The page's one task: finding a course. */ search?: { value: string; onChange: (v: string) => void } }) {
  return (
    <div className="ds-page min-h-screen bg-canvas text-ink pb-20" dir="rtl">
      <Navbar />
      <main className={cn(PAGE, "space-y-8")}>
        <SectionTabs />
        <Stage art="reviews" title="تقييمات المواد" text="وش قالوا عنها اللي درسوها قبلك.">
          {search && (
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-[#4b4880]" aria-hidden />
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                aria-label="ابحث عن مادة"
                placeholder="ابحث برمز المادة أو اسمها…"
                className="h-12 w-full rounded-control border-0 bg-white ps-10 pe-4 text-body text-[#1b1845] outline-none placeholder:text-[#5d5a85] focus-visible:ring-3 focus-visible:ring-white/60"
              />
            </div>
          )}
        </Stage>
        {children}
      </main>
    </div>
  );
}

/** Hard and heavy are warnings, not merits: they do not share a colour with useful. */
const barTone = (k: RatingKey, v: number) => (k === "usefulness" ? "bg-success-ink" : v >= 4 ? "bg-warning-ink" : "bg-ink-muted");
const reviews = (n: number) => (n === 1 ? "تقييم واحد" : count(n, "تقييم", "تقييمات", "تقييمين"));

/** Fewer than this and a percentage would look settled. */
const ENOUGH = 5;

function Recommended({ pct, of, className }: { pct: number; of: number; className?: string }) {
  const most = pct >= 50;
  const Icon = most ? ThumbsUp : ThumbsDown;
  return (
    <p className={cn("flex items-center gap-1.5", className)}>
      <Icon className={cn("size-4 shrink-0", most ? "text-success-ink" : "text-danger-ink")} aria-hidden />
      {of < ENOUGH
        ? pct > 0
          ? `${Math.round((pct * of) / 100)} من ${of} ينصحون فيها`
          : of === 1
            ? "اللي قيّمها ما ينصح فيها"
            : `ولا واحد من ${of} ينصح فيها`
        : pct === 0 ? "ولا أحد ينصح فيها" : `${pct}% ينصحون فيها`}
    </p>
  );
}

function RatingBars({ averages }: { averages: Averages }) {
  return (
    <div className="space-y-2">
      {(Object.keys(RATING_LABELS) as RatingKey[]).map((k) => {
        const v = averages[k];
        return (
          <div key={k} className="flex items-center gap-3 text-caption">
            <span className="w-28 text-ink-muted">{RATING_LABELS[k].label}</span>
            <div className="flex-1 h-2 rounded-full bg-surface-sunken overflow-hidden">
              <div className={cn("h-full rounded-full", barTone(k, v ?? 0))} style={{ width: `${((v ?? 0) / 5) * 100}%` }} />
            </div>
            <span className="nums w-14 text-left">{v === null ? "—" : `${v} من 5`}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Course detail + review form ───────────────────────────────────────
function CourseView({
  course,
  onBack,
  onChanged,
}: {
  course: CourseDetail;
  onBack: () => void;
  onChanged: (c: CourseDetail) => void;
}) {
  const others = course.reviews.filter((r) => !r.mine);
  return (
    <div className="space-y-6 animate-in fade-in">
      <DsButton variant="bare" onClick={onBack} className="tap-area text-small text-ink-muted hover:text-ink">
        → كل المواد
      </DsButton>
      <Card className="border border-line bg-surface shadow-card rounded-card p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-small text-info-ink">{course.code}</p>
            <h2 className="text-heading font-bold">{course.name || course.my_course_name || course.code}</h2>
          </div>
          <Badge variant="outline">{reviews(course.count)}</Badge>
        </div>
        {course.count > 0 ? (
          <>
            <RatingBars averages={course.averages} />
            {course.recommend_pct !== null && (
              <Recommended pct={course.recommend_pct} of={course.count} className="text-body" />
            )}
          </>
        ) : (
          <p className="text-small text-ink-muted">ما فيه تقييمات للحين.</p>
        )}
      </Card>

      {course.can_review ? (
        <ReviewForm course={course} onChanged={onChanged} />
      ) : (
        <VerifyRecordCard
          alreadyVerified={course.record_verified}
          onVerified={async () => {
            try {
              onChanged(await api.get(`/api/community/courses/${encodeURIComponent(course.code)}`));
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "تعذّر تحديث المادة");
            }
          }}
        />
      )}

      <section className="space-y-3">
        <h3 className="font-bold flex items-center gap-2">
          <MessageSquareQuote className="w-5 h-5 text-info-ink" />
          نصايح الطلاب
        </h3>
        {others.filter((r) => r.tip).length === 0 && (
          <p className="text-small text-ink-muted">ما فيه نصايح مكتوبة للحين.</p>
        )}
        {others
          .filter((r) => r.tip)
          .map((r) => (
            <ReviewCard key={r.id} review={r} code={course.code} />
          ))}
      </section>
    </div>
  );
}

function ReviewCard({ review, code }: { review: Review; code: string }) {
  const [reported, setReported] = useState(false);
  const report = async () => {
    try {
      await api.post(`/api/community/courses/${code}/reviews/${review.id}/report`, {});
      setReported(true);
      toast.success("شكرًا، وصلنا البلاغ.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر إرسال البلاغ");
    }
  };
  return (
    <Card className="border border-line bg-surface shadow-card rounded-card p-4 space-y-2">
      <div className="flex items-center gap-2 text-caption text-ink-muted">
        <Badge variant="outline" className="text-caption">
          {review.status === "completed" ? "درس المادة" : "يدرسها حاليًا"}
        </Badge>
        {review.semester && <span>{review.semester}</span>}
        {review.recommend ? (
          <ThumbsUp className="w-3 h-3 text-success-ink" />
        ) : (
          <ThumbsDown className="w-3 h-3 text-danger-ink" />
        )}
        <DsButton variant="bare"
          onClick={report}
          disabled={reported}
          className="tap-area mr-auto flex items-center gap-1 hover:text-danger-ink disabled:opacity-50"
          title="إبلاغ عن محتوى غير لائق"
        >
          <Flag className="w-3 h-3" />
          {reported ? "تم الإبلاغ" : "إبلاغ"}
        </DsButton>
      </div>
      <p className="text-small leading-relaxed whitespace-pre-line">{review.tip}</p>
    </Card>
  );
}

function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex" dir="ltr" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <DsButton variant="bare" key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} من 5`} aria-pressed={n === value} className="focus-ring grid size-11 place-items-center rounded-control">
          <Star
            className={cn("w-6 h-6 transition-colors", n <= value ? "fill-brand text-info-ink" : "text-ink")}
          />
        </DsButton>
      ))}
    </div>
  );
}

function ReviewForm({ course, onChanged }: { course: CourseDetail; onChanged: (c: CourseDetail) => void }) {
  const mine = course.my_review;
  const [ratings, setRatings] = useState<Record<RatingKey, number>>(
    mine?.ratings ?? { difficulty: 0, workload: 0, usefulness: 0 },
  );
  const [recommend, setRecommend] = useState<boolean | null>(mine ? mine.recommend : null);
  const [tip, setTip] = useState(mine?.tip ?? "");
  const [semester, setSemester] = useState(mine?.semester ?? "");
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);

  const complete = Object.values(ratings).every((v) => v > 0) && recommend !== null;

  const save = async () => {
    if (!complete) return;
    setSaving(true);
    try {
      const data: CourseDetail = await fetchWithAuth(`/api/community/courses/${course.code}/review`, {
        method: "PUT",
        body: JSON.stringify({ ...ratings, recommend, tip, semester }),
      });
      onChanged(data);
      toast.success(mine ? "تم تحديث تقييمك" : "شكرًا! تقييمك يفيد زملاءك");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر حفظ التقييم");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      const data: CourseDetail = await api.delete(`/api/community/courses/${course.code}/review`);
      onChanged(data);
      toast.success("تم حذف تقييمك");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر الحذف");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border border-line bg-surface shadow-card border-info-line rounded-card p-6 space-y-5">
      <h3 className="font-bold">{mine ? "تقييمك" : "قيّم المادة"}</h3>
      {(Object.keys(RATING_LABELS) as RatingKey[]).map((k) => (
        <div key={k} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-small font-semibold">{RATING_LABELS[k].label}</p>
            <p className="text-caption text-ink-muted">
              1 = {RATING_LABELS[k].low} · 5 = {RATING_LABELS[k].high}
            </p>
          </div>
          <StarInput label={RATING_LABELS[k].label} value={ratings[k]} onChange={(v) => setRatings((r) => ({ ...r, [k]: v }))} />
        </div>
      ))}
      <div className="flex items-center gap-2" role="group" aria-label="تنصح فيها؟">
        <span className="text-small font-semibold ml-2">تنصح فيها؟</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRecommend(true)}
          aria-pressed={recommend === true}
          className={cn("rounded-control gap-1", recommend === true && "border-success-line text-success-ink")}
        >
          <ThumbsUp className="w-4 h-4" /> نعم
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRecommend(false)}
          aria-pressed={recommend === false}
          className={cn("rounded-control gap-1", recommend === false && "border-danger-line text-danger-ink")}
        >
          <ThumbsDown className="w-4 h-4" /> لا
        </Button>
      </div>
      <Input
        value={semester}
        onChange={(e) => setSemester(e.target.value)}
        aria-label="متى درستها؟ (اختياري)"
        placeholder="متى درستها؟ (اختياري) مثل: الأول 1447"
        maxLength={40}
        className="h-10 rounded-control"
      />
      <div className="space-y-1">
        <textarea
          value={tip}
          onChange={(e) => setTip(e.target.value)}
          maxLength={600}
          rows={4}
          aria-label="نصيحتك للي بيدرسها"
          placeholder="نصيحتك للي بيدرسها: كيف تذاكرها؟ وش أهم شي فيها؟ (بدون أسماء أو روابط)"
          className="w-full rounded-control border border-line bg-transparent p-3 text-small outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <p className="text-caption text-ink-muted text-left">{tip.length}/600</p>
      </div>
      <p className="text-caption text-ink-muted">
        يظهر تقييمك بدون اسمك. إذا بلّغ عنه 3 طلاب ينخفي تلقائيًا.
      </p>
      <div className="flex gap-2">
        <Button onClick={save} disabled={!complete || saving} className="rounded-control bg-brand hover:bg-brand-hover">
          {saving && <Loader2 className="w-4 h-4 animate-spin ml-1" />}
          {mine ? "تحديث التقييم" : "نشر التقييم"}
        </Button>
        {mine && (
          <Button variant="outline" onClick={() => setAsking(true)} disabled={saving} className="rounded-control text-danger-ink gap-1">
            <Trash2 className="w-4 h-4" /> حذف
          </Button>
        )}
      </div>
      {asking && <ConfirmDialog open onOpenChange={setAsking} title="حذف تقييمك" description="بينحذف تقييمك ونصيحتك لهذي المادة. ما ترجع بعدها." confirmLabel="احذفه" destructive onConfirm={() => void remove()} />}
    </Card>
  );
}
