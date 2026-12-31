/**
 * Conversations on this device that the account does not have yet. The account's
 * copy replaces the device's when it arrives; one of these is not in it because
 * it was never sent (the page was closed too soon, or there was no network).
 */
const KEY = "uqu_unsent_chats";

export function unsentChats(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function put(ids: Set<string>) {
  try {
    if (ids.size) localStorage.setItem(KEY, JSON.stringify([...ids]));
    else localStorage.removeItem(KEY);
  } catch {
    /* no room: the account still gets it when it can */
  }
}

export const markUnsent = (id: string) => put(unsentChats().add(id));
export function markSent(id: string) {
  const ids = unsentChats();
  if (ids.delete(id)) put(ids);
}

/** The account's conversations, with this device's unsent ones in their place. */
export function withUnsent<T extends { id: string; updatedAt: string }>(theirs: T[], here: T[]): T[] {
  const unsent = unsentChats();
  const mine = here.filter((t) => unsent.has(t.id));
  if (!mine.length) return theirs;
  const all = new Map(theirs.map((t) => [t.id, t]));
  for (const t of mine) if ((all.get(t.id)?.updatedAt ?? "") < t.updatedAt) all.set(t.id, t);
  return [...all.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
