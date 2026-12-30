import { cn } from "@/lib/utils";

/** The drawn sign of each page (public/look/icons.webp, 4 by 3), the same thing its opening picture shows. */
const AT: Record<string, number> = {
  "/course": 0,
  "/schedule": 1,
  "/exams": 2,
  "/attendance": 3,
  "/pomodoro": 4,
  "/locations": 5,
  "/community": 6,
  "/transcript": 7,
  "/gpa": 8,
  "/advisor": 9,
  "/study": 10,
  "/profile": 11,
};

export const hasPageIcon = (href: string) => href in AT;

export function PageIcon({ href, className }: { href: string; className?: string }) {
  const n = AT[href] ?? 0;
  return (
    <span
      aria-hidden
      className={cn("inline-block size-7 shrink-0 bg-no-repeat", className)}
      style={{ backgroundImage: "url(/look/icons.webp)", backgroundSize: "400% 300%", backgroundPosition: `${((n % 4) / 3) * 100}% ${(Math.floor(n / 4) / 2) * 100}%` }}
    />
  );
}
