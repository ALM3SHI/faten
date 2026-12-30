"use client";

import { CheckCircle2, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { buttonClass } from "@/components/ds/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Exam } from "@/lib/exams";

/** What can be done with one exam in the list. */
export default function ExamMenu({ exam, onEdit, onDelete, onToggleDone }: { exam: Exam; onEdit: () => void; onDelete: () => void; onToggleDone: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`خيارات ${exam.subject}`} className={buttonClass({ variant: "quiet", className: "size-11 px-0 text-ink-muted" })}>
        <MoreVertical aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onClick={onToggleDone}>
          <CheckCircle2 aria-hidden /> {exam.done ? "رجّعه للقادمة" : "خلّصته"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil aria-hidden /> تعديل
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete} className="text-danger-ink">
          <Trash2 aria-hidden /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
