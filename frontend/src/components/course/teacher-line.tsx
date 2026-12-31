"use client";

import { OwnLine } from "@/components/own-line";
import { courseKey } from "@/lib/courses";

/** Who teaches it and where they sit: the university gives us neither, so the student writes it once. */
export function TeacherLine({ code, className }: { code: string; className?: string }) {
  return <OwnLine kind="uqu_course_teachers" name={courseKey(code)} ask="اكتب الدكتور ومكتبه" label="الدكتور ومكتبه" placeholder="مثال: د. خالد، مكتب 14، ساعاته الأحد 10" className={className} />;
}
