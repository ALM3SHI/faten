import { SUBJECTS, subjectOf } from "@/lib/subjects";
import { cn } from "@/lib/utils";

/**
 * The place a course has in the site's world: bridges between peaks for
 * networks, a fortress for security… One painted sheet per look
 * (public/look/subjects-*.webp, three by three in SUBJECTS order), so every
 * cover on a page is a single download. Decorative: the name is beside it.
 */
export function SubjectCover({ name, code, className }: { name: string; code?: string; className?: string }) {
  const i = SUBJECTS.indexOf(subjectOf(name, code));
  return (
    <span className={cn("block overflow-hidden bg-info-soft", className)} aria-hidden>
      <span
        className="subject-cover block size-full motion-base transition-transform group-hover:scale-105"
        style={{ backgroundPosition: `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%` }}
      />
    </span>
  );
}
