"use client";

import { useState, useSyncExternalStore } from "react";

let shown: Date | null = null;

/** The same Date until the minute changes, so what is worked out from it is not worked out again. */
function read(): Date {
  const minute = Math.floor(Date.now() / 60_000);
  if (!shown || Math.floor(shown.getTime() / 60_000) !== minute) shown = new Date();
  return shown;
}

function subscribe(changed: () => void): () => void {
  let timer = 0;
  const next = () => {
    timer = window.setTimeout(() => {
      changed();
      next();
    }, 60_000 - (Date.now() % 60_000) + 20);
  };
  // a page that slept missed its minutes: read the clock the moment it is looked at
  const back = () => {
    if (document.visibilityState !== "visible") return;
    window.clearTimeout(timer);
    changed();
    next();
  };
  next();
  document.addEventListener("visibilitychange", back);
  window.addEventListener("pageshow", back);
  window.addEventListener("focus", back);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("pageshow", back);
    window.removeEventListener("focus", back);
  };
}

/** The time by the minute, still right after the page slept; null before the browser takes over. */
export function useNow(): Date | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** The same, for a page that is only ever drawn in the browser: it opens on the device's own time. */
export function useClock(): Date {
  const [first] = useState(() => new Date());
  return useNow() ?? first;
}
