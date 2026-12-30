/**
 * The lecture file the student is about to study, kept in memory while they
 * move between pages: a file sent in the chat is already picked when «ذاكر
 * محاضرة» opens, however they got there, and is never asked for twice.
 * Let go once studying starts, when they remove it, or on sign-out.
 */
export const studyFile: { current: File | null } = { current: null };
