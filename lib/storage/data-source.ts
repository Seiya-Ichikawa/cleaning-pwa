export type StorageKind = "local" | "supabase";

export function resolveStorageKind(env: {
  dataSource?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): StorageKind {
  if (env.dataSource === "local") return "local";
  if (!env.supabaseUrl || !env.supabaseAnonKey) return "local";
  return "supabase";
}
