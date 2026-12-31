"use client";

import Link from "next/link";
import { EmptyState } from "@/components/ds/states";
import { buttonClass } from "@/components/ds/button";

export function EmptyTranscriptState() {
  return (
    <EmptyState
      mood="think"
      title="ما عندنا سجلك للحين"
      text="ملف PDF من البوابة، ونحسب منه معدلك وساعاتك، وتجرّب هنا درجات فصلك."
      className="bg-surface py-12"
      action={
        <Link href="/transcript" className={buttonClass({ variant: "primary" })}>
          ارفع سجلك
        </Link>
      }
    />
  );
}
