"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { SECTIONS } from "@/lib/nav";
import { normalizePath } from "@/lib/routes";

/** Longer than this and the page is not coming: the sign of it goes. */
const GIVE_UP = 15_000;

/**
 * A press on a link shows at once. The next page's code can take a second or
 * two on a phone's network, and until it came nothing on the screen moved: the
 * site looked stuck and was pressed again. The link pressed is marked
 * (`data-going`) and a line runs along the top until the page is there.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [from, setFrom] = useState<string | null>(null);
  const link = useRef<HTMLAnchorElement | null>(null);
  const going = from !== null && from === pathname;

  useEffect(() => {
    let timer = 0;
    const clear = () => {
      window.clearTimeout(timer);
      link.current?.removeAttribute("data-going");
      link.current = null;
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || normalizePath(to.pathname) === normalizePath(window.location.pathname)) return;
      clear();
      link.current = a;
      a.setAttribute("data-going", "");
      setFrom(pathname);
      timer = window.setTimeout(() => {
        clear();
        setFrom(null);
      }, GIVE_UP);
    };
    // before the link's own handler, which stops the browser from following it
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
      setFrom(null); // or coming Back here would look like still leaving
    };
    // a new page: the old link's sign goes with this effect's end
  }, [pathname]);

  return going ? <div role="progressbar" aria-label="الصفحة تفتح" className="route-progress" /> : null;
}

/** The five spaces, fetched once the first page is at rest: opening one is then a matter of drawing it. Not on a connection that is paid for or crawling. */
export function PrepareSpaces() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const ready = Boolean(user) && !loading;
  useEffect(() => {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!ready || net?.saveData || /2g/.test(net?.effectiveType ?? "")) return;
    const t = window.setTimeout(() => SECTIONS.forEach((s) => router.prefetch(s.pages[0].href)), 2500);
    return () => window.clearTimeout(t);
  }, [ready, router]);
  return null;
}
