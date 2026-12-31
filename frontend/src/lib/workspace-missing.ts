import { create } from "zustand";

/**
 * True when the account's record could not be read from anywhere: the server
 * did not answer, and neither Firestore nor this device holds a copy. The pages
 * then say so (components/route-guard.tsx) instead of treating the student as
 * new and asking for the transcript again.
 */
export const useWorkspaceMissing = create<{ missing: boolean; /** The sign-in itself could not be loaded: nobody is known yet. */ closed: boolean }>(() => ({ missing: false, closed: false }));
