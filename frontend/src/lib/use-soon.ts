import { useEffect } from "react";

/**
 * Fetches what a press on this page will need once the page is at rest: a
 * dialog's code comes with the first press otherwise, and on a phone's network
 * the button seems dead for a second. Pass a list made outside the component.
 */
export function useSoon(parts: readonly (() => Promise<unknown>)[]): void {
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let on = true;
    const t = window.setTimeout(async () => {
      // one at a time, so nothing the student asks for waits behind them
      for (const part of parts) if (on) await part().catch(() => {});
    }, 1800);
    return () => {
      on = false;
      window.clearTimeout(t);
    };
  }, [parts]);
}
