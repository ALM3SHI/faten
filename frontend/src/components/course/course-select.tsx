"use client";

import { ChevronDown, Library } from "lucide-react";
import { courseKey } from "@/lib/courses";
import { useCurrentCourses } from "@/lib/use-courses";

/**
 * «المادة: …» under a file: shows the course it belongs to and changes it.
 * A native select lies over the text, so a phone opens its own picker.
 * Nothing before the student has courses.
 */
export function CourseSelect({ value, onChange, label }: { value: string | null | undefined; onChange: (code: string | null) => void; label: string }) {
  const courses = useCurrentCourses();
  if (courses.length === 0 && !value) return null;
  const key = courseKey(value);
  const known = courses.find((c) => c.key === key);
  return (
    <span className="relative inline-flex max-w-full items-center gap-1.5 rounded-control text-caption font-bold text-info-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand">
      <Library className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate" aria-hidden>{key ? known?.name ?? value : "حدّد المادة"}</span>
      <ChevronDown className="size-3.5 shrink-0" aria-hidden />
      <select
        aria-label={label}
        value={known ? known.key : key}
        onChange={(e) => onChange(e.target.value || null)}
        className="absolute inset-x-0 -inset-y-3 w-full cursor-pointer opacity-0"
      >
        <option value="">بدون مادة</option>
        {key && !known && <option value={key}>{value}</option>}
        {courses.map((c) => (
          <option key={c.key} value={c.key}>{c.name}</option>
        ))}
      </select>
    </span>
  );
}
