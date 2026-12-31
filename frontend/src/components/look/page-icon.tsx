import { cn } from "@/lib/utils";
import { PAGE_ICONS } from "@/components/look/page-icons";

/** Where each page's painted sign is in public/look/icons.webp (4 by 3): what the desert look wears. */
const PAINTED = ["/course", "/schedule", "/exams", "/attendance", "/pomodoro", "/locations", "/community", "/transcript", "/gpa", "/advisor", "/study", "/profile"];

export const hasPageIcon = (href: string) => href in PAGE_ICONS;

/** A page's sign: the site's own drawing, or, in the desert look, a painted one (globals.css picks). */
export function PageIcon({ href, className }: { href: string; className?: string }) {
  const n = PAINTED.indexOf(href);
  return (
    <span aria-hidden className={cn("inline-block size-7 shrink-0", className)}>
      <svg viewBox="0 0 32 32" className="page-sign size-full">
        {PAGE_ICONS[href]}
      </svg>
      <span
        className="page-sign-painted size-full bg-no-repeat"
        style={{ backgroundImage: "url(/look/icons.webp)", backgroundSize: "400% 300%", backgroundPosition: `${((n % 4) / 3) * 100}% ${(Math.floor(n / 4) / 2) * 100}%` }}
      />
    </span>
  );
}
