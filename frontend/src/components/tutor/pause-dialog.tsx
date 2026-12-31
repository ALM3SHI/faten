"use client";

import { useRef } from "react";
import { PauseCircle, PlayCircle } from "lucide-react";
import { Button } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** The paused lesson, over the whole screen. Escape goes on with it. */
export function PauseDialog({ onResume, onExit }: { onResume: () => void; onExit: () => void }) {
  const resume = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onResume()}>
      <DialogContent showCloseButton={false} initialFocus={resume} dir="rtl" className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 items-center justify-center rounded-none border-0 bg-surface p-6 sm:max-w-none">
        <div className="max-w-sm space-y-4 text-center">
          <PauseCircle className="mx-auto size-12 text-info-ink" aria-hidden />
          <DialogTitle className="text-heading font-bold">الجلسة متوقفة</DialogTitle>
          <DialogDescription className="text-small leading-7 text-ink-muted">تقدّمك محفوظ بعد كل خطوة. ترجع متى ما حبيت، من هذا الجهاز أو غيره، وتكمل من نفس النقطة.</DialogDescription>
          <div className="flex flex-col gap-2">
            <Button ref={resume} variant="primary" onClick={onResume}>
              <PlayCircle aria-hidden /> استكمال
            </Button>
            <Button onClick={onExit}>الخروج إلى محاضراتي</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
