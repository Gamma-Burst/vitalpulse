import { getSupabaseRpcGateToken } from "@/lib/push-store";
import type { CommunityStreakEntry } from "@/types/vitalpulse";

export const COMMUNITY_AVATAR_EMOJIS = [
  "🔥",
  "💪",
  "🏃",
  "🥊",
  "🥗",
  "🧘",
  "⚡",
  "🦊",
  "🏆",
  "✨",
] as const;

const ALLOWED_EMOJI_SET = new Set<string>(COMMUNITY_AVATAR_EMOJIS);
const STREAK_SHARE_PREFIX = "streak_share:";

interface SupabaseRpcDeviceRow {
  device_id: string;
  encrypted_subscription: string;
  timezone: string;
  schedule_spec: unknown;
  fired_keys: unknown;
}

interface StoredStreakShareSpec {
  kind: "streak_share_v1";
  memberId: string;
  displayName: string;
  avatarEmoji: string;
  currentStreak: number;
  bestStreak: number;
  milestoneLabel: string;
  motto: string;
  cheersCount: number;
  sharedAt: string;
  updatedAt: string;
}

const STARTER_COMMUNITY_ENTRIES: CommunityStreakEntry[] = [
  {
    memberId: "fw-team-claire",
    displayName: "Claire · Communauté FW",
    avatarEmoji: "🔥",
    currentStreak: 14,
    bestStreak: 21,
    milestoneLabel: "Habitude ancrée",
    motto: "1 verre d'eau + marche chaque matin",
    cheersCount: 12,
    sharedAt: "2026-11-14T08:00:00.000Z",
    updatedAt: "2026-11-28T08:00:00.000Z",
  },
  {
    memberId: "fw-team-mehdi",
    displayName: "Mehdi · Communauté FW",
    avatarEmoji: "🥊",
    currentStreak: 9,
    bestStreak: 14,
    milestoneLabel: "Semaine de feu",
    motto: "Boxe thaï + suivi protéines régulier",
    cheersCount: 8,
    sharedAt: "2026-11-19T08:00:00.000Z",
    updatedAt: "2026-11-28T08:00:00.000Z",
  },
  {
    memberId: "fw-team-sofia",
    displayName: "Sofia · Communauté FW",
    avatarEmoji: "🥗",
    currentStreak: 5,
    bestStreak: 11,
    milestoneLabel: "Flamme lancée",
    motto: "Zéro pression, 1 petite action par jour",
    cheersCount: 6,
    sharedAt: "2026-11-23T08:00:00.000Z",
    updatedAt: "2026-11-28T08:00:00.000Z",
  },
];

const globalForStreakShares = globalThis as unknown as {
  __fwStreakShares?: Map<string, CommunityStreakEntry>;
};

function getMemoryStore(): Map<string, CommunityStreakEntry> {
  if (!globalForStreakShares.__fwStreakShares) {
    globalForStreakShares.__fwStreakShares = new Map<string, CommunityStreakEntry>();
    for (const seed of STARTER_COMMUNITY_ENTRIES) {
      globalForStreakShares.__fwStreakShares.set(seed.memberId, { ...seed });
    }
  }
  return globalForStreakShares.__fwStreakShares;
}

export function isValidCommunityMemberId(memberId: unknown): memberId is string {
  return typeof memberId === "string" && /^[a-zA-Z0-9_-]{6,64}$/.test(memberId.trim());
}

export function sanitizeCommunityDisplayName(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 32);
}

export function sanitizeCommunityAvatarEmoji(raw: unknown): string {
  const candidate = typeof raw === "string" ? raw.trim() : "";
  return ALLOWED_EMOJI_SET.has(candidate) ? candidate : "🔥";
}

export function sanitizeCommunityMotto(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 80);
}

function sanitizeMilestoneLabel(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
  return (cleaned || "Étincelle").slice(0, 40);
}

function clampStreakDays(val: unknown, min = 0): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(3650, Math.round(n)));
}

function getSupabaseRestConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "") || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

async function callSupabaseRpc<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const cfg = getSupabaseRestConfig();
  if (!cfg) {
    throw new Error("SUPABASE_NOT_CONFIGURED");
  }
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`SUPABASE_RPC_${fnName}_HTTP_${res.status}:${errText.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

function parseCloudRow(row: SupabaseRpcDeviceRow): CommunityStreakEntry | null {
  if (!row || typeof row.device_id !== "string" || !row.device_id.startsWith(STREAK_SHARE_PREFIX)) {
    return null;
  }
  const spec = row.schedule_spec as Partial<StoredStreakShareSpec> | null;
  if (!spec || typeof spec !== "object" || spec.kind !== "streak_share_v1") {
    return null;
  }
  const memberId = String(spec.memberId || row.device_id.slice(STREAK_SHARE_PREFIX.length)).trim();
  if (!isValidCommunityMemberId(memberId)) return null;

  const displayName = sanitizeCommunityDisplayName(spec.displayName) || "Membre FW";
  const currentStreak = clampStreakDays(spec.currentStreak, 0);
  const bestStreak = Math.max(currentStreak, clampStreakDays(spec.bestStreak, 0));
  const cheersCount = Math.max(0, Math.min(1000000, Math.round(Number(spec.cheersCount) || 0)));

  return {
    memberId,
    displayName,
    avatarEmoji: sanitizeCommunityAvatarEmoji(spec.avatarEmoji),
    currentStreak,
    bestStreak,
    milestoneLabel: sanitizeMilestoneLabel(spec.milestoneLabel),
    motto: sanitizeCommunityMotto(spec.motto),
    cheersCount,
    sharedAt:
      typeof spec.sharedAt === "string" && Number.isFinite(Date.parse(spec.sharedAt))
        ? spec.sharedAt
        : new Date().toISOString(),
    updatedAt:
      typeof spec.updatedAt === "string" && Number.isFinite(Date.parse(spec.updatedAt))
        ? spec.updatedAt
        : new Date().toISOString(),
  };
}

function sortAndMergeEntries(
  entries: CommunityStreakEntry[],
  limit = 30
): CommunityStreakEntry[] {
  const byId = new Map<string, CommunityStreakEntry>();
  for (const starter of STARTER_COMMUNITY_ENTRIES) {
    byId.set(starter.memberId, { ...starter });
  }
  for (const entry of entries) {
    byId.set(entry.memberId, entry);
  }
  const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
  return Array.from(byId.values())
    .sort((a, b) => {
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
      if (b.cheersCount !== a.cheersCount) return b.cheersCount - a.cheersCount;
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .slice(0, safeLimit);
}

export async function listCommunityStreakShares(limit = 30): Promise<{
  persistedCloud: boolean;
  entries: CommunityStreakEntry[];
}> {
  const mem = getMemoryStore();
  if (!getSupabaseRestConfig()) {
    return {
      persistedCloud: false,
      entries: sortAndMergeEntries(Array.from(mem.values()), limit),
    };
  }

  try {
    const rows = await callSupabaseRpc<SupabaseRpcDeviceRow[]>("fw_list_push_devices", {
      p_gate: getSupabaseRpcGateToken(),
    });
    const parsed: CommunityStreakEntry[] = [];
    if (Array.isArray(rows)) {
      for (const row of rows) {
        const item = parseCloudRow(row);
        if (item) {
          parsed.push(item);
          mem.set(item.memberId, item);
        }
      }
    }
    return {
      persistedCloud: true,
      entries: sortAndMergeEntries(parsed, limit),
    };
  } catch (err) {
    console.warn("[streak-cloud] list fallback to memory:", err);
    return {
      persistedCloud: false,
      entries: sortAndMergeEntries(Array.from(mem.values()), limit),
    };
  }
}

export async function upsertCommunityStreakShare(input: {
  memberId: string;
  displayName: string;
  avatarEmoji?: string;
  currentStreak: number;
  bestStreak: number;
  milestoneLabel?: string;
  motto?: string;
}): Promise<{ persistedCloud: boolean; entry: CommunityStreakEntry }> {
  const mem = getMemoryStore();
  const memberId = input.memberId.trim();
  const displayName = sanitizeCommunityDisplayName(input.displayName) || "Membre FW";
  const currentStreak = clampStreakDays(input.currentStreak, 0);
  const requestedBest = Math.max(currentStreak, clampStreakDays(input.bestStreak, 0));

  let existing: CommunityStreakEntry | undefined = mem.get(memberId);
  if (getSupabaseRestConfig()) {
    try {
      const currentList = await listCommunityStreakShares(50);
      const found = currentList.entries.find((e) => e.memberId === memberId);
      if (found) existing = found;
    } catch {
      // ignore lookup error and rely on memory
    }
  }

  const nowIso = new Date().toISOString();
  const entry: CommunityStreakEntry = {
    memberId,
    displayName,
    avatarEmoji: sanitizeCommunityAvatarEmoji(input.avatarEmoji),
    currentStreak,
    bestStreak: Math.max(existing?.bestStreak ?? 0, requestedBest),
    milestoneLabel: sanitizeMilestoneLabel(input.milestoneLabel),
    motto: sanitizeCommunityMotto(input.motto),
    cheersCount: existing?.cheersCount ?? 0,
    sharedAt: existing?.sharedAt ?? nowIso,
    updatedAt: nowIso,
  };

  mem.set(memberId, entry);

  if (!getSupabaseRestConfig()) {
    return { persistedCloud: false, entry };
  }

  const payload: StoredStreakShareSpec = {
    kind: "streak_share_v1",
    ...entry,
  };

  try {
    await callSupabaseRpc("fw_upsert_push_device", {
      p_gate: getSupabaseRpcGateToken(),
      p_device_id: `${STREAK_SHARE_PREFIX}${memberId}`,
      p_encrypted_sub: "streak_share_v1",
      p_timezone: "Europe/Brussels",
      p_schedule: payload,
    });
    return { persistedCloud: true, entry };
  } catch (err) {
    console.warn("[streak-cloud] upsert fallback to memory:", err);
    return { persistedCloud: false, entry };
  }
}

export async function cheerCommunityStreakShare(memberIdRaw: string): Promise<{
  ok: boolean;
  persistedCloud: boolean;
  memberId: string;
  cheersCount: number;
}> {
  const memberId = memberIdRaw.trim();
  const mem = getMemoryStore();
  const listRes = await listCommunityStreakShares(50);
  const target =
    listRes.entries.find((e) => e.memberId === memberId) ?? mem.get(memberId);

  if (!target) {
    return { ok: false, persistedCloud: false, memberId, cheersCount: 0 };
  }

  const updated: CommunityStreakEntry = {
    ...target,
    cheersCount: target.cheersCount + 1,
    updatedAt: new Date().toISOString(),
  };
  mem.set(memberId, updated);

  if (!getSupabaseRestConfig()) {
    return {
      ok: true,
      persistedCloud: false,
      memberId,
      cheersCount: updated.cheersCount,
    };
  }

  const payload: StoredStreakShareSpec = {
    kind: "streak_share_v1",
    ...updated,
  };

  try {
    await callSupabaseRpc("fw_upsert_push_device", {
      p_gate: getSupabaseRpcGateToken(),
      p_device_id: `${STREAK_SHARE_PREFIX}${memberId}`,
      p_encrypted_sub: "streak_share_v1",
      p_timezone: "Europe/Brussels",
      p_schedule: payload,
    });
    return {
      ok: true,
      persistedCloud: true,
      memberId,
      cheersCount: updated.cheersCount,
    };
  } catch (err) {
    console.warn("[streak-cloud] cheer fallback to memory:", err);
    return {
      ok: true,
      persistedCloud: false,
      memberId,
      cheersCount: updated.cheersCount,
    };
  }
}

export async function deleteCommunityStreakShare(memberIdRaw: string): Promise<{
  ok: boolean;
  persistedCloud: boolean;
  deleted: boolean;
}> {
  const memberId = memberIdRaw.trim();
  const mem = getMemoryStore();
  const existed = mem.delete(memberId);

  if (!getSupabaseRestConfig()) {
    return { ok: true, persistedCloud: false, deleted: existed };
  }

  try {
    const res = await callSupabaseRpc<{ pruned?: number }>("fw_mark_fired_and_prune", {
      p_gate: getSupabaseRpcGateToken(),
      p_fired_updates: [],
      p_dead_device_ids: [`${STREAK_SHARE_PREFIX}${memberId}`],
    });
    return {
      ok: true,
      persistedCloud: true,
      deleted: existed || Number(res?.pruned || 0) > 0,
    };
  } catch (err) {
    console.warn("[streak-cloud] delete fallback to memory:", err);
    return { ok: true, persistedCloud: false, deleted: existed };
  }
}
