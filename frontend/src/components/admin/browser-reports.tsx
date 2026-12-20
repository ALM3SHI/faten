"use client";

import { Bug, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { AdminOverview } from "@/lib/admin";

function when(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** What broke in students' browsers, and what the CSP would block (backend/services/client_reports.py). */
export function BrowserReports({ errors = [], csp = [] }: { errors?: AdminOverview["client_errors"]; csp?: AdminOverview["csp_reports"] }) {
  return (
    <>
      <Card className="space-y-4 rounded-card border border-line bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-subheading font-bold">
          <Bug className="size-5 text-danger-ink" aria-hidden />
          أخطاء في متصفحات الطلاب
        </h2>
        {errors.length === 0 ? (
          <p className="text-small text-ink-muted">ما وصلنا أي خطأ من المتصفحات. 🎉</p>
        ) : (
          <ul className="space-y-3">
            {errors.map((e) => (
              <li key={e.id} className="space-y-1 rounded-card border border-line p-4 text-small">
                <div className="flex flex-wrap justify-between gap-2 text-caption text-ink-muted">
                  <span>
                    {e.path || "—"} · {e.kind}
                  </span>
                  <span>
                    {e.count}× · آخر مرة {when(e.lastSeen)}
                  </span>
                </div>
                <p className="font-mono text-caption break-all" dir="ltr">
                  {e.message}
                </p>
                {e.source && (
                  <p className="font-mono text-caption text-ink-muted break-all" dir="ltr">
                    {e.source}
                    {e.line ? `:${e.line}` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-4 rounded-card border border-line bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-subheading font-bold">
          <ShieldAlert className="size-5 text-warning-ink" aria-hidden />
          ما كانت سياسة أمان المحتوى (CSP) بتمنعه
        </h2>
        <p className="text-caption text-ink-muted">
          السياسة الآن في وضع «تقرير فقط». لما تخلو هذي القائمة من شي يخص موقعنا لمدة أسبوع، نقدر نفعّل المنع.
        </p>
        {csp.length === 0 ? (
          <p className="text-small text-ink-muted">ما وصل أي تقرير.</p>
        ) : (
          <ul className="space-y-2">
            {csp.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 rounded-card border border-line px-4 py-3 text-small">
                <span className="font-mono text-caption break-all" dir="ltr">
                  {r.directive} ← {r.blocked}
                </span>
                <span className="text-caption text-ink-muted">
                  {r.document || "—"} · {r.count}× · {when(r.lastSeen)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
