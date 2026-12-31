/**
 * A line on the page where فطن likes to be (components/companion): the floor of
 * a painting, the top of the chat box. Put it in a `relative` box. It draws
 * nothing itself.
 */
export function FennecHome({ from = 0.1, to = 0.9, className = "bottom-0" }: { /** The part of its width he keeps to, from the left. */ from?: number; to?: number; className?: string }) {
  return <div aria-hidden data-fennec-home="top" data-from={from} data-to={to} className={`pointer-events-none absolute inset-x-0 h-0 ${className}`} />;
}
