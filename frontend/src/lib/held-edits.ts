/**
 * What the student changes while their account is still on its way.
 *
 * The free server can take a minute to wake. Meanwhile the pages show what this
 * device has saved, and can be used. When the account arrives it is put in
 * place of the saved copy, so a change made in between is held here and put
 * back, unless the same thing was changed on another device since: then the
 * account's copy stays, and the student is told.
 */
import { taskKey, usePlanStore } from "@/store/planStore";
import { useChatHistoryStore } from "@/store/chatHistoryStore";
import { useProfileStore } from "@/store/profileStore";
import { useScheduleStore } from "@/store/scheduleStore";
import { useTranscriptStore } from "@/store/transcriptStore";

const read = () => {
  const { plan, model, generatedAt, completed } = usePlanStore.getState();
  const { basic, goals, preferences, lastUpdated } = useProfileStore.getState();
  const s = useScheduleStore.getState();
  const c = useChatHistoryStore.getState();
  return {
    profile: { basic, goals, preferences, lastUpdated },
    schedule: { schedule: s.schedule, lastUpdated: s.lastUpdated },
    transcript: useTranscriptStore.getState(),
    plan: { plan, model, generatedAt, completed },
    chats: { threads: c.threads, activeId: c.activeId },
  };
};
type Copy = ReturnType<typeof read>;

const differ = <T extends object>(a: T, b: T) => (Object.keys(a) as (keyof T)[]).some((k) => a[k] !== b[k]);
/** A plan as one string: the server's copy is never the same object. */
const planSign = ({ plan, completed }: Copy["plan"]) =>
  JSON.stringify([(plan?.tasks ?? []).map((t) => [taskKey(t), t.title, t.durationMinutes]).sort(), [...completed].sort()]);

/** Whether this device has anything of the student's to show before the account answers. */
export function hasSavedCopy(): boolean {
  const { schedule, transcript, plan } = read();
  return schedule.schedule.length > 0 || transcript.completedCourses.length > 0 || transcript.currentCourses.length > 0 || Boolean(plan.plan?.tasks?.length);
}

export function holdEdits() {
  const base = read();
  let mine: Copy | null = null;
  return {
    /** Right before the account's copy is put in place. */
    now: () => {
      mine ??= read(); // a second way that also answered is not the student's doing
    },
    /** After it, with sync on again: puts the student's changes back (which saves them). Returns what another device had changed. */
    settle(): string[] {
      if (!mine) return [];
      const there = read();
      const lost: string[] = [];
      const back = (edited: boolean, elsewhere: boolean, name: string, put: () => void) => {
        if (!edited) return;
        if (elsewhere) lost.push(name);
        else put();
      };
      const { profile, schedule, transcript, plan, chats } = mine;
      back(differ(profile, base.profile), there.profile.lastUpdated !== base.profile.lastUpdated && differ(there.profile, profile), "بياناتك", () => useProfileStore.setState(profile));
      back(differ(schedule, base.schedule), there.schedule.lastUpdated !== base.schedule.lastUpdated && differ(there.schedule, schedule), "جدولك", () => useScheduleStore.setState(schedule));
      back(transcript !== base.transcript, there.transcript.lastUpdated !== base.transcript.lastUpdated && there.transcript !== transcript, "سجلك", () => useTranscriptStore.setState(transcript));
      back(differ(plan, base.plan), planSign(there.plan) !== planSign(base.plan) && differ(there.plan, plan), "أسبوعك", () => usePlanStore.setState(plan));
      // a conversation begun meanwhile joins the others, and stays open
      if (differ(chats, base.chats)) {
        const known = new Map(there.chats.threads.map((t) => [t.id, t]));
        for (const t of chats.threads) if ((known.get(t.id)?.updatedAt ?? "") < t.updatedAt) known.set(t.id, t);
        const threads = [...known.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        useChatHistoryStore.setState({ threads, activeId: chats.activeId && known.has(chats.activeId) ? chats.activeId : null });
      }
      return lost;
    },
  };
}
