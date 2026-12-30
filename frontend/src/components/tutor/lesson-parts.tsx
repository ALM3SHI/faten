"use client";

import {
  AlertTriangle,
  BookOpen,
  Bookmark,
  Code2,
  FileText,
  GitCompare,
  Globe,
  HelpCircle,
  Lightbulb,
  ListOrdered,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { BotMarkdown } from "@/components/bot-markdown";
import { Button } from "@/components/ds/button";
import { cn } from "@/lib/utils";
import { TeachingTool } from "@/components/tutor/tools/teaching-tool";
import { placeTools, type LessonPart, type PartRole, type TeachingTool as Tool } from "@/lib/tutor";

const ROLE: Record<PartRole, { label: string; icon: LucideIcon; box?: string }> = {
  idea: { label: "الفكرة", icon: Lightbulb },
  why: { label: "لماذا نحتاجه؟", icon: HelpCircle },
  how: { label: "كيف يعمل؟", icon: ListOrdered },
  example: { label: "مثال", icon: BookOpen },
  real_world: { label: "من الواقع", icon: Globe, box: "border-info-line bg-info-soft" },
  code: { label: "الكود خطوة بخطوة", icon: Code2 },
  mistake: { label: "خطأ شائع", icon: AlertTriangle, box: "border-warning-line bg-warning-soft" },
  compare: { label: "مقارنة", icon: GitCompare },
  summary: { label: "الخلاصة", icon: Bookmark, box: "border-success-line bg-success-soft" },
};

/** Where a piece comes from — the student's own file, or help that is not in it. */
function Origin({ part, onSlide }: { part: LessonPart; onSlide: (p: number) => void }) {
  if (part.origin === "added") {
    return (
      <span className="inline-flex items-center gap-1 text-caption font-bold text-ink-muted" title="شرح إضافي من فطن ليس في ملفك">
        <Sparkles className="size-3" aria-hidden /> إضافة توضيحية
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-caption font-bold text-info-ink">
      <FileText className="size-3" aria-hidden /> من ملفك
      {part.pages.slice(0, 4).map((p) => (
        <Button
          key={p}
          variant="bare"
          type="button"
          onClick={() => onSlide(p)}
          aria-label={`افتح الشريحة ${p}`}
          className="h-5 rounded-full border border-info-line px-1.5 text-caption font-bold hover:bg-info-soft"
        >
          ص {p}
        </Button>
      ))}
    </span>
  );
}

/**
 * A lesson part as teaching pieces on a page: each one says what it is for (the
 * idea, why it matters, an example, a common mistake…) and where it comes from,
 * so the student can tell their lecture from the tutor's added help. The
 * picture and the tools sit under the piece they explain.
 */
export function LessonParts({
  parts,
  reviewed,
  visual,
  tools = [],
  onSlide,
}: {
  parts: LessonPart[];
  reviewed?: boolean;
  /** the part's picture */
  visual?: React.ReactNode;
  tools?: Tool[];
  onSlide: (p: number) => void;
}) {
  const placed = placeTools(parts, tools);
  const how = parts.findIndex((p) => p.role === "how");
  const picture = how >= 0 ? how : 0;
  return (
    <div className="space-y-8">
      {parts.map((part, i) => {
        const role = ROLE[part.role] ?? ROLE.idea;
        const Icon = role.icon;
        return (
          <div key={i} className="space-y-4">
            <section
              aria-label={role.label}
              data-origin={part.origin}
              className={cn("flex gap-3 sm:gap-4", role.box && `rounded-card border p-4 ${role.box}`)}
            >
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", role.box ? "bg-surface" : "bg-info-soft text-info-ink")} aria-hidden>
                <Icon className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h3 className="text-subheading font-bold">{role.label}</h3>
                  <Origin part={part} onSlide={onSlide} />
                </div>
                <BotMarkdown content={part.md} onSlide={onSlide} />
              </div>
            </section>
            {i === picture && visual}
            {placed[i].map((t) => (
              <TeachingTool key={t.title} tool={t} onSlide={onSlide} />
            ))}
          </div>
        );
      })}
      <p className="flex items-start gap-1.5 border-t border-line pt-3 text-caption leading-6 text-ink-muted">
        <ShieldCheck className="mt-1 size-3.5 shrink-0" aria-hidden />
        <span>
          «من ملفك» مأخوذ من شرائحك، و«إضافة توضيحية» شرح من فطن ليس في ملفك.
          {reviewed ? " راجعنا كل ما وُسم «من ملفك» مقابل صفحاتك." : ""}
        </span>
      </p>
    </div>
  );
}
