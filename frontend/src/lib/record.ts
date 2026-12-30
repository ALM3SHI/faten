/**
 * The student's academic record: one way in, one way to read it.
 *
 * Every upload goes through `saveRecord`, so it always updates both the
 * record and the profile. Every page that needs the student's name, major,
 * number or GPA reads `profileWithRecord`, so nobody is asked for something
 * the record already says.
 */

import type { ParsedTranscript } from "@/lib/transcript-parser";
import { useProfileStore, type ProfileBasic, type ProfileGoals } from "@/store/profileStore";
import { useTranscriptStore } from "@/store/transcriptStore";

/** Save a parsed transcript and copy what it states into the profile. */
export function saveRecord(record: ParsedTranscript): void {
  useTranscriptStore.getState().setTranscript(record);
  const profile = useProfileStore.getState();
  const basic: Partial<ProfileBasic> = {};
  // An English-only record must not replace the Arabic name the student goes by.
  const name = record.name || (profile.basic.name ? null : record.nameEn);
  if (name) basic.name = name;
  if (record.major) basic.major = record.major;
  if (record.studentId) basic.studentId = record.studentId;
  if (record.planHours && record.planHours > 0) basic.totalPlanHours = record.planHours;
  if (Object.keys(basic).length > 0) profile.setBasic(basic);
  if (record.gpa && record.gpa > 0) profile.setGoals({ currentGpa: record.gpa });
}

export interface RecordFacts {
  name: string | null;
  nameEn: string | null;
  studentId: string | null;
  major: string | null;
  gpa: number | null;
}

/**
 * The profile with its blanks filled from the record. What the student typed
 * is kept, except the current GPA: the record is the official source for it.
 */
export function profileWithRecord<P extends { basic: ProfileBasic; goals: ProfileGoals }>(profile: P, record: RecordFacts): P {
  return {
    ...profile,
    basic: {
      ...profile.basic,
      name: profile.basic.name || record.name || record.nameEn || "",
      major: profile.basic.major || record.major || "",
      studentId: profile.basic.studentId || record.studentId || "",
    },
    goals: { ...profile.goals, currentGpa: record.gpa || profile.goals.currentGpa },
  };
}
