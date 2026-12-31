"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { PageIcon } from "@/components/look/page-icon";
import { LogoMark } from "@/components/logo";

export type FatenMode = "chat" | "study" | "tutor";

/**
 * The two modes of فطن, one switch on all their pages:
 *   «اسأل»   (/chat)    — anything: regulations, your record, your week
 *   «ذاكر»   (/study, /tutor) — study a lecture file
 * On a wide screen the sidebar already lists them, so it is not said twice.
 */
export function ChatModeSwitch({ active, className }: { active: FatenMode; className?: string }) {
  const current = active === "tutor" ? "study" : active;
  const items = [
    { id: "chat", href: "/chat", label: "اسأل" },
    { id: "study", href: "/study", label: "ذاكر محاضرة" },
  ] as const;
  return (
    <nav aria-label="وضع فطن" className={cn("inline-flex rounded-control border border-line bg-surface-sunken p-1 lg:hidden", className)}>
      {items.map(({ id, href, label }) => (
        <Link
          key={id}
          href={href}
          prefetch={false}
          aria-current={current === id ? "page" : undefined}
          className={cn(
            "inline-flex h-10 items-center sm:h-9 gap-1.5 whitespace-nowrap rounded-control px-2 text-small sm:px-3 font-semibold motion-fast transition-colors focus-ring",
            current === id ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink",
          )}
        >
          {id === "chat" ? <LogoMark className="size-6 max-sm:hidden" /> : <PageIcon href={href} className="size-6 max-sm:hidden" />}
          {label}
        </Link>
      ))}
    </nav>
  );
}
