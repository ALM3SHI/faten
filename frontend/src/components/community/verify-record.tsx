"use client";

import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { FileDrop } from "@/components/ds/field";
import { fetchWithAuth } from "@/lib/api";
import { toast } from "@/lib/toast";
import { count } from "@/lib/format-date";

export interface VerificationStatus {
  verified: boolean;
  count: number;
  verifiedAt: string | null;
}

export function verifyRecord(file: File): Promise<VerificationStatus> {
  const form = new FormData();
  form.append("file", file);
  return fetchWithAuth("/api/community/verification", { method: "POST", body: form }) as Promise<VerificationStatus>;
}

/**
 * Shown where a student can't review a course yet. Reviews rest on the
 * courses the server itself read in the transcript PDF
 * (backend/services/record_verify.py), not on the record the browser saved.
 */
export function VerifyRecordCard({
  alreadyVerified,
  onVerified,
}: {
  alreadyVerified: boolean;
  onVerified: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const out = await verifyRecord(file);
      toast.success(`تم توثيق سجلك: ${count(out.count, "مادة", "مواد", "مادتين")}.`);
      onVerified();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر توثيق السجل");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="flex items-center gap-2 font-bold">
        <ShieldCheck className="size-5 text-info-ink" aria-hidden />
        {alreadyVerified ? "المادة مو موجودة في سجلك الموثّق" : "وثّق سجلك لتقييم المواد"}
      </p>
      <p className="text-small leading-7 text-ink-muted">
        {alreadyVerified
          ? "إذا درستها بعد آخر توثيق، ارفع سجلك الأحدث."
          : "عشان تبقى التقييمات من طلاب درسوا المادة، ارفع ملف سجلك الأكاديمي (PDF) مرة وحدة."}{" "}
        يقرأ الخادم منه رموز المواد فقط، ولا نحفظ الملف ولا نرسله للذكاء الاصطناعي. الرقم الجامعي
        يُحفظ مشفّرًا (بصمة لا تُقرأ) حتى لا يُوثَّق السجل نفسه بأكثر من حساب.
      </p>
      <FileDrop
        title={busy ? "نوثّق سجلك…" : "اختر ملف السجل الأكاديمي (PDF)"}
        hint="أو اسحب الملف هنا"
        accept=".pdf,application/pdf"
        disabled={busy}
        onFile={upload}
      />
      {busy && <Loader2 className="mx-auto size-5 animate-spin text-ink-muted" aria-label="نوثّق سجلك" />}
    </div>
  );
}
