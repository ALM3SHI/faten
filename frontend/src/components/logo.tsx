import { Fennec } from "@/components/fennec/fennec";

/**
 * Faten's brand mark: his own face, the same everywhere (navbar, login,
 * landing page), in the colours of the chosen look.
 */
export function LogoMark({ className }: { className?: string }) {
  return <Fennec still className={className ?? "size-10"} />;
}
