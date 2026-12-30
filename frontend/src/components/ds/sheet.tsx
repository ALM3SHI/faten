"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ds/button";

/**
 * A panel that rises from the bottom edge — the phone-friendly way to show
 * details over a page (a room on the map, a filter). Built on the same
 * dialog primitive as the app's dialogs: focus is trapped, Escape closes it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 dark:bg-black/60" />
        <DialogPrimitive.Popup
          className={cn(
            "ds-sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-dialog border border-b-0 border-line bg-surface-raised text-ink shadow-dialog outline-none",
            "pb-[env(safe-area-inset-bottom)] [animation:ds-sheet-up_var(--ds-slow)_var(--ds-ease)]",
            className,
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line py-2 ps-5 pe-2">
            <DialogPrimitive.Title className="text-subheading font-bold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close render={<IconButton label="إغلاق" />}>
              <X aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto p-5">{children}</div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
