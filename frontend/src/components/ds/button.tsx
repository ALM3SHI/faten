import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Design system v2 button. One primary action per screen; everything else is
 * secondary or quiet. The default size is a 44px touch target. Primary and
 * secondary ones are keys: they stand on an edge and go down when pressed.
 */
export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "picture" | "pictureQuiet" | "bare";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap select-none motion-fast transition-colors focus-ring disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "key border-transparent bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "key border-line-strong bg-surface text-ink hover:bg-surface-sunken",
  quiet: "border-transparent bg-transparent text-ink hover:bg-surface-sunken",
  danger: "border-danger-line bg-danger-soft text-danger-ink hover:border-danger-ink",
  // over a painting, which is the same by day and by night: so are they
  picture: "key border-transparent bg-white text-[#2a2466] hover:bg-white/90",
  pictureQuiet: "border-white/40 bg-transparent text-white hover:bg-white/15",
  bare: "",
};

/**
 * `bare`: no look of its own — only the shared focus ring and disabled
 * behaviour. For controls whose shape is the content itself (a day in the
 * week strip, an inline text action, a checkbox circle), styled by the caller.
 */
const BARE = "focus-ring disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none";

const SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-small",
  md: "h-11 px-4 text-body",
  lg: "h-12 px-6 text-subheading",
};

export function buttonClass({
  variant = "secondary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  if (variant === "bare") return cn(BARE, className);
  return cn(BASE, VARIANT[variant], SIZE[size], className);
}

export interface ButtonProps extends React.ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, announces "busy" and blocks further clicks. */
  loading?: boolean;
}

export function Button({ variant, size, loading = false, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      // not `disabled`: that would drop the keyboard to the top of the page
      aria-disabled={loading || undefined}
      className={buttonClass({ variant, size, className: cn(loading && "cursor-default opacity-60", className) })}
      {...props}
      onClick={loading ? (e) => e.preventDefault() : props.onClick}
    >
      {loading && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />}
      {children}
    </button>
  );
}

/** An icon with no visible text. `label` is required: it is the button's name. */
export function IconButton({
  label,
  variant = "quiet",
  className,
  children,
  type = "button",
  ...props
}: Omit<React.ComponentProps<"button">, "aria-label"> & { label: string; variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(BASE, VARIANT[variant], "size-11 [&_svg]:size-5", className)}
      {...props}
    >
      {children}
    </button>
  );
}
