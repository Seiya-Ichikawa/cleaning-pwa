import { RemoteRequestError } from "@/lib/storage/supabase-repository";

/** 参加 RPC の戻り値。旧形式の `{ space_id }` も成功として扱う。 */
export function parseJoinSpaceResult(data: unknown): { spaceId: string } {
  if (!data || typeof data !== "object") {
    throw new RemoteRequestError("invalid rpc");
  }
  const record = data as Record<string, unknown>;
  if (record.ok === false) {
    const error = typeof record.error === "string" ? record.error : "INVALID_CODE";
    throw new RemoteRequestError(error);
  }
  if (typeof record.space_id !== "string") {
    throw new RemoteRequestError("invalid rpc");
  }
  return { spaceId: record.space_id };
}
