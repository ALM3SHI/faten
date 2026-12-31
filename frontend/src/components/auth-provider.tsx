"use client";

import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import type { User } from "firebase/auth";
import {
  hasSavedFirebaseSession,
  hasSignedInHint,
  loadFirebase,
  loadSync,
  setSignedInHint,
} from "@/lib/firebase/lazy";
import { isProtectedPath, normalizePath } from "@/lib/routes";
import {
  clearAuthenticatedUidTracking,
  clearUserStores,
  purgePersistedDataIfAccountSwitched,
  setStoresOwnerUid,
} from "@/lib/auth-utils";
import { hydrateWorkspaceFromApi } from "@/lib/workspace";
import { hasSavedCopy, holdEdits } from "@/lib/held-edits";
import { toast } from "@/lib/toast";
import { fetchPomodoroStats } from "@/lib/pomodoro";
import { usePomodoroStore } from "@/store/pomodoroStore";
import { useWorkspaceMissing } from "@/lib/workspace-missing";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

interface AuthContextType {
  user: User | null;
  /** Raw users/{uid} Firestore document (free-form). */
  profile: Record<string, unknown> | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
});

export const useAuth = () => useContext(AuthContext);

const noSubscribe = () => () => {};

/** How long the first page of a new device waits before another way is tried. */
const PATIENCE_MS = 4000;
const wait = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  // Firebase is loaded on demand (see lib/firebase/lazy): protected pages and
  // /login need it now; a public page only if this browser signed in before.
  const pathname = usePathname();
  const mustStart =
    isProtectedPath(pathname) || normalizePath(pathname) === "/login";
  // null while hydrating (the server has no localStorage), then the real value.
  const hint = useSyncExternalStore(noSubscribe, hasSignedInHint, () => null);
  const [started, setStarted] = useState(false);
  // Once started, Firebase stays: navigating back to a public page keeps the session.
  if (!started && (mustStart || hint === true)) setStarted(true);
  const hintChecked = hint !== null;

  // No hint on a public page: ask Firebase's own saved session before
  // treating the visitor as signed out (students signed in before the hint).
  const [probed, setProbed] = useState(false);
  useEffect(() => {
    if (started || hint !== false) return;
    let alive = true;
    void hasSavedFirebaseSession().then((saved) => {
      if (!alive) return;
      if (saved) setStarted(true);
      setProbed(true);
    });
    return () => {
      alive = false;
    };
  }, [started, hint]);

  useEffect(() => {
    if (!started) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const [
        { auth, db },
        { onAuthStateChanged },
        { doc, getDoc, setDoc },
        sync,
      ] = await Promise.all([
        loadFirebase(),
        import("firebase/auth"),
        import("firebase/firestore"),
        loadSync(),
      ]);
      if (cancelled) return;
      const {
        attachStoreSync,
        hydrateAttendance,
        hydrateExams,
        hydrateStudyPacks,
        hydrateUserWorkspace,
  sendUnsentChats,
        pauseSyncForLogout,
      } = sync;

      // Wire Zustand → Firestore subscriptions once for the lifetime of the
      // app. attachStoreSync() is idempotent; the listeners stay attached
      // across auth state changes and gate themselves on auth.currentUser.
      attachStoreSync();

      unsubscribe = onAuthStateChanged(auth, async (user) => {
        setUser(user);
        setSignedInHint(!!user);
        if (user) {
          // off until this account's own copy is here: emptying the stores of the
          // one before must not be saved over it
          pauseSyncForLogout();
          purgePersistedDataIfAccountSwitched(user.uid);
          setStoresOwnerUid(user.uid);
          // what this device has saved is shown at once; what the student changes
          // while the account is on its way is kept
          const held = holdEdits();
          const saved = hasSavedCopy();
          if (saved) setLoading(false);

          const bring = async () => {
            // Sync with Firestore. A failed read must not block the app either, nor a slow one.
            const readProfile = async () => {
              try {
                const docRef = doc(db, "users", user.uid);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                  setProfile(docSnap.data());
                } else {
                  // Create initial profile if doesn't exist
                  const initialProfile = {
                    uid: user.uid,
                    email: user.email,
                    createdAt: new Date().toISOString(),
                    basic: { name: user.displayName || "" },
                    goals: { currentGpa: 0, targetGpa: 0 },
                  };
                  await setDoc(docRef, initialProfile);
                  setProfile(initialProfile);
                }
              } catch (err) {
                console.warn("[auth] profile read failed — using saved data:", err);
              }
            };
            await Promise.race([readProfile(), wait(PATIENCE_MS)]);

            // Phase 1: prefer backend workspace loader; fall back to direct
            // Firestore pull if the API is unreachable.
            // A server that sleeps takes a minute to wake, and Firestore does not
            // sleep: with nothing saved to show, it is asked after a few seconds.
            let settled = false;
            const fromApi = hydrateWorkspaceFromApi(held.now, () => settled || auth.currentUser?.uid !== user.uid);
            const first = saved ? await fromApi : await Promise.race([fromApi, wait(PATIENCE_MS)]);
            let known = first === true;
            if (!known) {
              try {
                await hydrateUserWorkspace(user.uid, held.now);
                // Firestore answered: an account with nothing in it is a new student
                known = true;
              } catch (err) {
                console.error("[auth] hydrateUserWorkspace failed:", err);
                known = (await fromApi) === true;
              }
            }
            settled = true;
            const lost = held.settle();
            sendUnsentChats(user.uid);
            if (lost.length) toast.info(`${lost.join(" و")} تغيّر من جهاز ثاني، فتعديلك الأخير ما انحفظ. راجعه وسوّه مرة ثانية.`);
            useWorkspaceMissing.setState({
              missing:
                !known && useTranscriptStore.getState().completedCourses.length === 0 && useTranscriptStore.getState().currentCourses.length === 0 && useScheduleStore.getState().schedule.length === 0,
            });

            // Study packs, exams and attendance live outside /api/workspace — merge
            // them on every sign-in. The pages wait for them a moment, not for ever.
            const extra = Promise.allSettled([
              hydrateStudyPacks(user.uid),
              hydrateExams(user.uid),
              hydrateAttendance(user.uid),
            ]).then((all) => {
              for (const r of all) {
                if (r.status === "rejected")
                  console.warn(
                    "[auth] hydrate study/exams/attendance failed:",
                    r.reason,
                  );
              }
            });
            await Promise.race([extra, wait(PATIENCE_MS)]);

            // Two small numbers: the pages do not wait for them.
            void fetchPomodoroStats()
              .then((stats) => {
                if (cancelled) return;
                const pomodoro = usePomodoroStore.getState();
                pomodoro.setCompletedSessions(stats.todaySessions);
                pomodoro.setCurrentStreak(stats.currentStreak);
              })
              .catch((err) => console.warn("[auth] fetchPomodoroStats failed:", err));
          };

          // Offline: everything the pages need is already saved on this device, and
          // fetching would only fail. The account is brought when the network is
          // back; until then nothing done here would reach it.
          if (!navigator.onLine) {
            setLoading(false);
            window.addEventListener("online", () => void bring(), { once: true });
            return;
          }
          await bring();
        } else {
          // Logout: stop sync immediately so any in-flight debounced pushes
          // don't fire under a stale or missing UID.
          pauseSyncForLogout();
          clearUserStores();
          clearAuthenticatedUidTracking();
          setProfile(null);
        }
        setLoading(false);
      });
    })().catch((err) => {
      console.error("[auth] could not start:", err);
      if (!cancelled) useWorkspaceMissing.setState({ closed: true });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [started]);

  // Until Firebase answers, a page that needs it is "loading"; a public page
  // with no sign-in hint is simply signed out.
  const effectiveLoading = started || mustStart || !hintChecked || !probed ? loading : false;

  return (
    <AuthContext.Provider value={{ user, profile, loading: effectiveLoading }}>
      {children}
    </AuthContext.Provider>
  );
};
