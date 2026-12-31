"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, MapPin, User, UserCog } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ACCOUNT_LINKS } from "@/lib/nav";
import { isAdmin } from "@/lib/admin";
import { cn } from "@/lib/utils";
import { PageIcon, hasPageIcon } from "@/components/look/page-icon";
import { useAuth } from "@/components/auth-provider";

const ICONS: Record<string, typeof User> = {
  "/profile": UserCog,
  "/locations": MapPin,
  "/admin": BarChart3,
};

/**
 * The avatar menu: everything that is not one of the spaces: profile
 * and goals, rooms and the indoor map, and the
 * admin dashboard for admins.
 */
export function AccountMenu({ name, active }: { name: string; active: boolean }) {
  const router = useRouter();
  const [admin, setAdmin] = useState(false);
  const uid = useAuth().user?.uid;

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    isAdmin(uid)
      .then((ok) => alive && setAdmin(ok))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [uid]);

  const links = ACCOUNT_LINKS.filter((l) => !l.adminOnly || admin);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-foreground/5 outline-none focus-visible:ring-2 focus-visible:ring-uqu-accent/50 transition-colors",
          active && "bg-uqu-accent/10",
        )}
      >
        <span className="w-8 h-8 rounded-full bg-uqu-accent/15 flex items-center justify-center text-uqu-accent font-black text-sm" aria-hidden>
          {name ? name.trim().charAt(0) : <User className="w-4 h-4" />}
        </span>
        <span className="hidden xl:inline text-xs font-bold text-foreground max-w-32 truncate">{name}</span>
        {/* The button's name is its content — the visible name when shown, then
            this — so the accessible name always contains what is on screen. */}
        <span className="sr-only">حسابي والقائمة</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[240px] p-1.5">
        {name && (
          <>
            <div className="px-2.5 py-2">
              <div className="text-sm font-black truncate">{name}</div>
              <div className="text-xs text-muted-foreground">حسابك والقائمة</div>
            </div>
            <DropdownMenuSeparator />
          </>
        )}
        {links.map((l) => {
          const Icon = ICONS[l.href] ?? User;
          return (
            <DropdownMenuItem
              key={l.href}
              onClick={() => router.push(l.href)}
              className="gap-2.5 px-2.5 py-2 text-sm font-semibold"
            >
              {hasPageIcon(l.href) ? <PageIcon href={l.href} className="size-6" /> : <Icon className="size-4 text-muted-foreground" aria-hidden />}
              {l.label}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => router.push("/privacy")}
          className="gap-2.5 px-2.5 py-2 text-xs text-muted-foreground"
        >
          الخصوصية والشروط
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
