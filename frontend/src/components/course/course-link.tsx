"use client";

import Link from "next/link";
import { courseHref, findCourse } from "@/lib/courses";
import { useCourses } from "@/lib/use-courses";
import { cn } from "@/lib/utils";

/** A course's name, wherever it is written, opens the course. Plain text when we don't know the course. */
export function CourseLink({ code, children, className }: { code: string | null | undefined; children: React.ReactNode; className?: string }) {
  const course = findCourse(useCourses(), code);
  if (!course) return <>{children}</>;
  return (
    <Link href={courseHref(course.key)} prefetch={false} className={cn("rounded-control hover:underline focus-ring", className)}>
      {children}
    </Link>
  );
}
