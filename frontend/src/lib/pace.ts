/**
 * An animation that costs only what it shows. `step` draws, and says how many
 * milliseconds may pass before it is needed again: 0 is the next frame. While
 * it waits nothing runs, so a page with a sitting fox on it is a still page;
 * asking for every frame and then doing nothing in most of them still makes
 * the browser put the whole page together sixty times a second.
 */
export function pace(step: (now: number) => number): { wake: () => void; stop: () => void } {
  let frame = 0;
  let timer = 0;
  let over = false;
  const run = (now: number) => {
    frame = 0;
    // a hidden page is woken by `back`
    if (over || document.hidden) return;
    const wait = step(now);
    if (over || frame) return;
    if (wait <= 20) frame = requestAnimationFrame(run);
    else timer = window.setTimeout(wake, wait - 8);
  };
  const wake = () => {
    window.clearTimeout(timer);
    if (!frame && !over) frame = requestAnimationFrame(run);
  };
  const back = () => !document.hidden && wake();
  document.addEventListener("visibilitychange", back);
  wake();
  return {
    wake,
    stop: () => {
      over = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    },
  };
}

/** Between two drawings of him: moving, and with nothing in him moving but his breath. */
export const LIVELY = 30;
export const CALM = 130;
