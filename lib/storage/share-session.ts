import { formatShareCode, normalizeShareCode } from "@/lib/share-code";

export const VIEW_MODE_KEY = "cleaning-pwa:view-mode";
export const SHARE_SESSION_KEY = "cleaning-pwa:share:v1";
export const SHARED_TASKS_KEY = "cleaning-pwa:shared:v1";

export type ViewMode = "personal" | "shared";

export interface ShareSession {
  spaceId: string;
  code: string | null;
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseViewMode(raw: string | null): ViewMode {
  return raw === "shared" ? "shared" : "personal";
}

export function parseShareSession(raw: unknown): ShareSession | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.spaceId !== "string" || !UUID.test(record.spaceId)) return null;
  if (record.code === null || record.code === undefined) {
    return { spaceId: record.spaceId, code: null };
  }
  if (typeof record.code !== "string") return null;
  const normalized = normalizeShareCode(record.code);
  if (!normalized) return { spaceId: record.spaceId, code: null };
  return { spaceId: record.spaceId, code: formatShareCode(normalized) };
}

export function readViewMode(storage: Storage | null): ViewMode {
  if (!storage) return "personal";
  try {
    return parseViewMode(storage.getItem(VIEW_MODE_KEY));
  } catch {
    return "personal";
  }
}

export function writeViewMode(storage: Storage | null, mode: ViewMode): void {
  if (!storage) return;
  try {
    storage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // 保存できないときは、この表示のあいだだけ切り替える。
  }
}

export function readShareSession(storage: Storage | null): ShareSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SHARE_SESSION_KEY);
    if (!raw) return null;
    return parseShareSession(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeShareSession(storage: Storage | null, session: ShareSession | null): void {
  if (!storage) return;
  try {
    if (!session) {
      storage.removeItem(SHARE_SESSION_KEY);
      return;
    }
    storage.setItem(SHARE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // 保存できないときはメモリ上の状態だけを使う。
  }
}
