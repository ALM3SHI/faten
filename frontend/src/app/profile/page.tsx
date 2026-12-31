"use client";

import { Navbar } from "@/components/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Save,
  LogOut,
  CalendarDays,
  CheckCircle2,
  Settings2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { logoutAndPurge } from "@/lib/auth-utils";
import { toast } from "@/lib/toast";
import { useTranscriptStore } from "@/store/transcriptStore";
import { useScheduleStore } from "@/store/scheduleStore";
import {
  useProfileStore,
  type ProfileBasic,
  type ProfileGoals,
  type ProfilePreferences,
} from "@/store/profileStore";
import dynamic from "next/dynamic";
import { useLatch } from "@/lib/use-latch";
import { PrivacyCard } from "@/components/profile/privacy-card";
import { NotificationsCard } from "@/components/profile/notifications-card";
import { ReplayTourButton } from "@/components/profile/replay-tour-button";
import { AdminLink } from "@/components/profile/admin-link";
import { PageTabs } from "@/components/ui/page-tabs";
// Dialogs load the first time they open, not with the page.
const SetupWizard = dynamic(() => import("@/components/setup-wizard/SetupWizard").then((m) => m.SetupWizard), { ssr: false });
const SmartPreferencesModal = dynamic(() => import("@/components/profile/SmartPreferencesModal").then((m) => m.SmartPreferencesModal), { ssr: false });
import { summarizePreferences } from "@/components/profile/preferenceOptions";
import { cn } from "@/lib/utils";
import { count, formatDay } from "@/lib/format-date";
import { profileWithRecord } from "@/lib/record";
import { CompanionCard } from "@/components/profile/companion-card";
import { LookCard } from "@/components/profile/look-card";
import { PAGE } from "@/components/ds/page";
import { Stage } from "@/components/look/stage";
import { Button as DsButton } from "@/components/ds/button";

type ProfileDraft = {
  basic: ProfileBasic;
  goals: ProfileGoals;
  preferences: ProfilePreferences;
};

function draftFromStore(): ProfileDraft {
  const s = useProfileStore.getState();
  return {
    basic: { ...s.basic },
    goals: { ...s.goals },
    preferences: { ...s.preferences },
  };
}

export default function ProfilePage() {
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isPrefsOpen, setIsPrefsOpen] = useState(false);
  const wizardMounted = useLatch(isWizardOpen);
  const prefsMounted = useLatch(isPrefsOpen);

  // Phase 4B.4 — edit in local draft; commit to store only on "حفظ التغييرات".
  const [draft, setDraft] = useState<ProfileDraft>(draftFromStore);
  const [dirty, setDirty] = useState(false);

  const storeBasic = useProfileStore((s) => s.basic);
  const storeGoals = useProfileStore((s) => s.goals);
  const storePreferences = useProfileStore((s) => s.preferences);
  const recordName = useTranscriptStore((s) => s.name);
  const recordNameEn = useTranscriptStore((s) => s.nameEn);
  const recordId = useTranscriptStore((s) => s.studentId);
  const recordMajor = useTranscriptStore((s) => s.major);
  const recordGpa = useTranscriptStore((s) => s.gpa);
  const setBasic = useProfileStore((s) => s.setBasic);
  const setGoals = useProfileStore((s) => s.setGoals);
  const setPreferences = useProfileStore((s) => s.setPreferences);

  useEffect(() => {
    if (!dirty) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror the store into the form until the user edits
      setDraft(
        profileWithRecord(
          { basic: storeBasic, goals: storeGoals, preferences: storePreferences },
          { name: recordName, nameEn: recordNameEn, studentId: recordId, major: recordMajor, gpa: recordGpa },
        ),
      );
    }
  }, [storeBasic, storeGoals, storePreferences, dirty, recordName, recordNameEn, recordId, recordMajor, recordGpa]);

  const summaryChips = summarizePreferences(draft.preferences);

  // Zustand-backed state for the unified setup card. We read the data
  // fields (not the function) so the component re-renders when either
  // store changes (e.g., when the wizard finishes).
  const hasTranscript = useTranscriptStore((s) => s.completedCourses.length > 0);
  const transcriptCourses = useTranscriptStore((s) => s.completedCourses.length);
  const transcriptCurrent = useTranscriptStore((s) => s.currentCourses.length);
  const transcriptUpdated = useTranscriptStore((s) => s.lastUpdated);
  const scheduleSlots = useScheduleStore((s) => s.schedule.length);
  const scheduleUpdated = useScheduleStore((s) => s.lastUpdated);
  const hasSchedule = scheduleSlots > 0;

  const handleSave = () => {
    const { targetGpa } = draft.goals;
    if (targetGpa < 0 || targetGpa > 4) {
      toast.error("المعدل المستهدف من 0 إلى 4.00.");
      document.getElementById("profile-target")?.focus();
      return;
    }
    setBasic({ ...draft.basic });
    setGoals({ ...draft.goals });
    setPreferences({ ...draft.preferences });
    setDirty(false);
    toast.success("حفظنا ملفك");
  };

  const handlePreferencesChange = (patch: Partial<ProfilePreferences>) => {
    setDraft((d) => ({
      ...d,
      preferences: { ...d.preferences, ...patch },
    }));
    setDirty(true);
  };

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />
      <main className={cn(PAGE, "space-y-6")}>
        <Stage
          art="profile"
          title="الملف الشخصي"
          text={[draft.basic.name, draft.basic.major].filter(Boolean).join("، ") || "اكتب بياناتك مرة وحدة، ويقرأ منها الموقع كله."}
        />

        <PageTabs
          label="أقسام الملف الشخصي"
          tabs={[
            {
              value: "data",
              label: "بياناتي",
              content: (
                <div className="space-y-6">
        <section aria-labelledby="papers-title" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="papers-title" className="text-heading font-bold">سجلك وجدولك</h2>
              <p className="mt-0.5 text-small text-ink-muted">
                {hasTranscript && hasSchedule ? "كل شي محفوظ. حدّثهم متى ما تغيّر شي." : "ارفعهم مرة وحدة، ويقرأ منهم الموقع كله."}
              </p>
            </div>
            <DsButton variant={hasTranscript && hasSchedule ? "secondary" : "primary"} onClick={() => setIsWizardOpen(true)}>
              {hasTranscript && hasSchedule ? "عرض أو تعديل" : "ارفع بياناتك"}
            </DsButton>
          </div>

          {(hasTranscript || hasSchedule) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <SetupSummaryCard
                title="السجل الأكاديمي"
                isReady={hasTranscript}
                primaryLine={
                  hasTranscript
                    ? `${count(transcriptCourses, "مادة منجزة", "مواد منجزة", "مادتين منجزتين")}، و${transcriptCurrent} هذا الفصل`
                    : "ما رفعته للحين"
                }
                secondaryLine={
                  transcriptUpdated
                      ? formatDay(transcriptUpdated)
                      : undefined
                }
              />
              <SetupSummaryCard
                title="الجدول الدراسي"
                isReady={hasSchedule}
                primaryLine={
                  hasSchedule
                    ? `${count(scheduleSlots, "محاضرة", "محاضرات", "محاضرتين")} في الأسبوع`
                    : "ما رفعته للحين"
                }
                secondaryLine={
                  scheduleUpdated
                    ? formatDay(scheduleUpdated)
                    : undefined
                }
              />
            </div>
          )}
        </section>

                  <div className="grid md:grid-cols-2 gap-6">
          {/* Basic Info */}
          <Card className="border border-line bg-surface shadow-card p-5 sm:p-7 rounded-card space-y-5">
            <h2 className="text-heading font-bold">البيانات الأساسية</h2>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="profile-name">الاسم الكامل</Label>
                <Input
                  id="profile-name"
                  value={draft.basic.name}
                  onChange={(e) => {
                    setDraft((d) => ({
                      ...d,
                      basic: { ...d.basic, name: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="اسمك"
                  className="rounded-control border border-line bg-surface shadow-card"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-major">التخصص الدراسي</Label>
                <Input
                  id="profile-major"
                  value={draft.basic.major}
                  onChange={(e) => {
                    setDraft((d) => ({
                      ...d,
                      basic: { ...d.basic, major: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="مثال: هندسة حاسب"
                  className="rounded-control border border-line bg-surface shadow-card"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-id">الرقم الجامعي</Label>
                <Input
                  id="profile-id"
                  value={draft.basic.studentId}
                  onChange={(e) => {
                    setDraft((d) => ({
                      ...d,
                      basic: { ...d.basic, studentId: e.target.value },
                    }));
                    setDirty(true);
                  }}
                  placeholder="4xxxxxxxx"
                  className="rounded-control border border-line bg-surface shadow-card"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-plan-hours">عدد ساعات الخطة</Label>
                <Input
                  id="profile-plan-hours"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.basic.totalPlanHours}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDraft((d) => ({
                      ...d,
                      basic: {
                        ...d.basic,
                        totalPlanHours:
                          raw === "" ? "" : Math.max(0, parseInt(raw, 10) || 0),
                      },
                    }));
                    setDirty(true);
                  }}
                  placeholder="مثال: 132"
                  className="rounded-control border border-line bg-surface shadow-card"
                />
                <p className="text-caption text-ink-muted leading-relaxed">
                  كل ساعات خطتك. نحسب منها كم باقي لك.
                </p>
              </div>
            </div>
          </Card>

          {/* Academic Goals */}
          <Card className="border border-line bg-surface shadow-card p-5 sm:p-7 rounded-card space-y-5">
            <h2 className="text-heading font-bold">الأهداف الأكاديمية</h2>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="profile-gpa">المعدل الحالي</Label>
                <Input
                  id="profile-gpa"
                  type="number"
                  step="0.01"
                  value={draft.goals.currentGpa}
                  readOnly={!!recordGpa}
                  aria-describedby={recordGpa ? "profile-gpa-source" : undefined}
                  onChange={(e) => {
                    setDraft((d) => ({
                      ...d,
                      goals: {
                        ...d.goals,
                        currentGpa: parseFloat(e.target.value) || 0,
                      },
                    }));
                    setDirty(true);
                  }}
                  className="rounded-control border border-line bg-surface shadow-card"
                />
                {recordGpa ? <p id="profile-gpa-source" className="text-caption text-ink-muted">من سجلك الأكاديمي.</p> : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-target">المعدل المستهدف</Label>
                <Input
                  id="profile-target"
                  type="number"
                  step="0.01"
                  min={0}
                  max={4}
                  aria-invalid={draft.goals.targetGpa > 4 || undefined}
                  value={draft.goals.targetGpa}
                  onChange={(e) => {
                    setDraft((d) => ({
                      ...d,
                      goals: {
                        ...d.goals,
                        targetGpa: parseFloat(e.target.value) || 0,
                      },
                    }));
                    setDirty(true);
                  }}
                  className="rounded-control border border-line bg-surface shadow-card"
                />
              </div>
            </div>

            <p className="text-small text-ink-muted">يبني عليها فطن نصايحه لك.</p>
          </Card>

                  </div>
                </div>
              ),
            },
            {
              value: "notifications",
              label: "الإعدادات",
              content: (
                <div className="grid gap-6">
          <LookCard />
          <CompanionCard />
          {/* Smart Preferences — compact summary; opens full hub in a modal */}
          <Card className="border border-line bg-surface shadow-card p-6 md:p-7 rounded-card relative overflow-hidden">
            <div className="relative flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-control bg-info-soft flex items-center justify-center text-info-ink shrink-0">
                  <Settings2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-subheading font-bold mb-1">تفضيلات المذاكرة</h2>
                  <p className="text-caption text-ink-muted">
                    نبني عليها خطة أسبوعك وجلسات تركيزك.
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setIsPrefsOpen(true)}
                variant="outline"
              >
                <Settings2 className="w-4 h-4" />
                تعديل التفضيلات
              </Button>
            </div>

            <div className="relative flex flex-wrap gap-2 mt-5">
              {summaryChips.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center px-3 py-1.5 rounded-control bg-surface-sunken border border-line text-small font-bold text-ink"
                >
                  {label}
                </span>
              ))}
            </div>
          </Card>
                  <NotificationsCard />
                </div>
              ),
            },
            {
              value: "account",
              label: "الخصوصية",
              content: (
                <div className="grid gap-6">
                  <PrivacyCard />
                  <div>
                    <ReplayTourButton />
                    <AdminLink />
                  </div>
                </div>
              ),
            },
          ]}
        />

        {/* logoutAndPurge wipes every saved slot and the browser's own storage
            before a hard navigation to /login, so the next user on this
            browser starts clean (lib/auth-utils.ts). */}
        <div className="border-t border-line pt-4">
          <DsButton variant="quiet" onClick={() => void logoutAndPurge("/login")} className="text-danger-ink">
            <LogOut aria-hidden /> خروج
          </DsButton>
        </div>

        {/* Unsaved edits (basic info, goals, preferences) — one save bar for all tabs. */}
        {dirty && (
          <div className="app-fixed-x fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+0.75rem)] lg:bottom-6 z-40 px-4 animate-in fade-in slide-in-from-bottom-2">
            <div className="mx-auto max-w-4xl flex items-center justify-between gap-3 rounded-card border border-info-line bg-surface shadow-card px-4 py-3">
              <span className="text-small font-bold">عندك تغييرات غير محفوظة</span>
              <Button onClick={handleSave} className="rounded-control bg-brand hover:bg-brand-hover gap-2">
                <Save className="w-4 h-4" />
                حفظ التغييرات
              </Button>
            </div>
          </div>
        )}
      </main>

      {wizardMounted && <SetupWizard isOpen={isWizardOpen} onClose={() => setIsWizardOpen(false)} />}
      {prefsMounted && (
        <SmartPreferencesModal
          isOpen={isPrefsOpen}
          onClose={() => setIsPrefsOpen(false)}
          preferences={draft.preferences}
          onPreferencesChange={handlePreferencesChange}
          note="تنحفظ مع باقي ملفك إذا ضغطت «حفظ التغييرات»."
        />
      )}
    </div>
  );
}

function SetupSummaryCard({
  title,
  isReady,
  primaryLine,
  secondaryLine,
}: {
  title: string;
  isReady: boolean;
  primaryLine: string;
  secondaryLine?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
      {isReady ? <CheckCircle2 className="size-6 shrink-0 text-success-ink" aria-label="محفوظ" /> : <CalendarDays className="size-6 shrink-0 text-ink-muted" aria-hidden />}
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        <p className="text-small text-ink-muted">{[primaryLine, secondaryLine].filter(Boolean).join("، ")}</p>
      </div>
    </div>
  );
}
