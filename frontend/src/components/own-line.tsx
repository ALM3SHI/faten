"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button, IconButton } from "@/components/ds/button";
import { Field, Input } from "@/components/ds/field";
import { LONGEST, useOwn, writeOwn, type OwnWords } from "@/lib/own-words";
import { cn } from "@/lib/utils";

/** One line of the student's own (lib/own-words.ts): asked for once, then read in its place. `picture`: on a painting, where the words are white. */
export function OwnLine({ kind, name, ask, label, placeholder, picture = false, className }: { kind: OwnWords; name: string; /** On the button, before there is a line. */ ask: string; /** The field's name. */ label: string; placeholder: string; picture?: boolean; className?: string }) {
  const line = useOwn(kind, name);
  const [draft, setDraft] = useState<string | null>(null);

  if (draft !== null) {
    return (
      <form
        className={cn("flex items-end gap-2", className)}
        onSubmit={(e) => {
          e.preventDefault();
          writeOwn(kind, name, draft);
          setDraft(null);
        }}
      >
        <Field label={label} className={cn("min-w-0 flex-1", picture && "[&_label]:text-white")}>
          <Input autoFocus value={draft} maxLength={LONGEST} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setDraft(null)} placeholder={placeholder} />
        </Field>
        <Button type="submit" variant={picture ? "picture" : "primary"}>احفظ</Button>
      </form>
    );
  }
  if (!line) {
    return (
      <Button size="sm" variant={picture ? "pictureQuiet" : "secondary"} onClick={() => setDraft("")} className={cn("tap-area", className)}>
        <Pencil aria-hidden /> {ask}
      </Button>
    );
  }
  return (
    <p className={cn("flex items-center gap-1 text-small", picture ? "text-white" : "text-ink", className)}>
      <span className="min-w-0 break-words">{line}</span>
      <IconButton label={`عدّل: ${label}`} onClick={() => setDraft(line)} className={cn("shrink-0", picture && "text-white hover:bg-white/15")}><Pencil aria-hidden /></IconButton>
    </p>
  );
}
