// Browser side of the cloud database.
// localStorage stays as a fast local copy; every change is also saved to Supabase in the background,
// and everything is loaded back from Supabase when you log in on any device.

import { emailKey } from "@frontend/lib/email-key";

const KEYS = {
  quiz: "ai_quiz_quizzes",
  attempt: "ai_quiz_attempts",
  revision: "ai_quiz_revision_cards",
  plan: "ai_quiz_study_plans",
} as const;
export type Kind = keyof typeof KEYS;
const KIND_LIST = Object.keys(KEYS) as Kind[];

const CURRENT_USER_KEY = "ai_quiz_current_user";
const USERS_KEY = "ai_quiz_users";

type Item = Record<string, any>;
export type SyncStatus = "ok" | "signed-out" | "error" | "unknown";

let status: SyncStatus = "unknown";
export const getSyncStatus = () => status;

const baseline: Record<Kind, Map<string, string>> = {
  quiz: new Map(),
  attempt: new Map(),
  revision: new Map(),
  plan: new Map(),
};
let hydratePromise: Promise<boolean> | null = null;
let hydrated = false;
const timers: Partial<Record<Kind, ReturnType<typeof setTimeout>>> = {};

const owner = (kind: Kind, item: Item) => (kind === "quiz" ? item.createdBy : item.userId);
const itemId = (kind: Kind, item: Item) => (kind === "plan" ? "plan" : String(item.id));

// Keys are sorted so the same data always gives the same text (the database may reorder keys)
function stable(v: any): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
}

function readLocal(kind: Kind): Item[] {
  try {
    return JSON.parse(localStorage.getItem(KEYS[kind]) || "[]");
  } catch {
    return [];
  }
}
function writeLocal(kind: Kind, items: Item[]) {
  localStorage.setItem(KEYS[kind], JSON.stringify(items));
}
function currentUserId(): string | null {
  try {
    const u = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || "null");
    return u?.id ?? null;
  } catch {
    return null;
  }
}

// Old accounts were stored only in this browser with a different id. Re-assign their data to the cloud account id.
function remapLegacyOwner(uid: string) {
  try {
    const me = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || "null");
    if (!me?.email) return;
    const legacy: Item[] = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
    const oldIds = new Set(legacy.filter((u) => emailKey(u.email) === emailKey(me.email) && u.id !== uid).map((u) => u.id));
    if (oldIds.size === 0) return;
    for (const kind of KIND_LIST) {
      const items = readLocal(kind);
      let changed = false;
      for (const it of items) {
        if (oldIds.has(owner(kind, it))) {
          if (kind === "quiz") it.createdBy = uid;
          else it.userId = uid;
          changed = true;
        }
      }
      if (changed) writeLocal(kind, items);
    }
  } catch {}
}

export function hydrateFromServer(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  hydratePromise = (async () => {
    const uid = currentUserId();
    if (!uid) return false;
    try {
      remapLegacyOwner(uid);
      const res = await fetch("/api/sync", { cache: "no-store" });
      if (res.status === 401) {
        status = "signed-out";
        return false;
      }
      if (!res.ok) throw new Error("sync failed");
      const { items } = (await res.json()) as { items: { kind: Kind; id: string; data: Item }[] };

      let anyChange = false;
      for (const kind of KIND_LIST) {
        const server = items.filter((i) => i.kind === kind);
        baseline[kind] = new Map(server.map((i) => [i.id, hash(stable(i.data))]));

        const local = readLocal(kind);
        let merged = [...local];
        for (const s of server) {
          // quizzes/attempts/cards have globally unique ids; the study plan is matched by owner
          const idx = merged.findIndex((l) => (kind === "plan" ? owner(kind, l) === uid : itemId(kind, l) === s.id));
          if (idx >= 0) {
            if (stable(merged[idx]) !== stable(s.data)) {
              merged[idx] = s.data; // the cloud copy is the truth
              anyChange = true;
            }
          } else {
            merged.push(s.data);
            anyChange = true;
          }
        }
        // remove duplicate copies of the same item (keep the first one)
        if (kind !== "plan") {
          const seen = new Set<string>();
          const unique = merged.filter((it) => {
            const id = itemId(kind, it);
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
          });
          if (unique.length !== merged.length) {
            merged = unique;
            anyChange = true;
          }
        }
        if (merged.length !== local.length || anyChange) writeLocal(kind, merged);
      }
      hydrated = true;
      status = "ok";
      // push anything that exists only in this browser (e.g. old data from before the cloud update)
      await Promise.all(KIND_LIST.map((k) => flush(k)));
      return anyChange;
    } catch {
      status = "error";
      return false;
    }
  })();
  return hydratePromise;
}

async function flush(kind: Kind) {
  const uid = currentUserId();
  if (!uid) return;
  if (!hydrated) {
    await (hydratePromise ?? hydrateFromServer());
    if (!hydrated) return;
  }
  const mine = readLocal(kind).filter((i) => owner(kind, i) === uid);
  const current = new Set(mine.map((i) => itemId(kind, i)));

  const changed = mine.filter((i) => {
    const id = itemId(kind, i);
    return baseline[kind].get(id) !== hash(stable(i));
  });
  const deleted = [...baseline[kind].keys()].filter((id) => !current.has(id));

  try {
    for (let i = 0; i < changed.length; i += 20) {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, items: changed.slice(i, i + 20) }),
      });
      if (res.status === 401) {
        status = "signed-out";
        return;
      }
      if (!res.ok) throw new Error("save failed");
    }
    if (deleted.length) {
      await fetch("/api/sync", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ids: deleted }),
      });
    }
    changed.forEach((i) => baseline[kind].set(itemId(kind, i), hash(stable(i))));
    deleted.forEach((id) => baseline[kind].delete(id));
    status = "ok";
  } catch {
    status = "error"; // data is still safe in this browser and is retried on the next change
  }
}

// Called by storage.ts after every local write
export function notifyChanged(kind: Kind) {
  if (typeof window === "undefined") return;
  clearTimeout(timers[kind]);
  timers[kind] = setTimeout(() => {
    flush(kind);
  }, 500);
}
