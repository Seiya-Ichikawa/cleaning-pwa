import { resolveStorageKind } from "@/lib/storage/data-source";
import { LocalStorageTaskRepository } from "@/lib/storage/local-storage-repository";
import type { TaskRepository } from "@/lib/storage/repository";

let repository: TaskRepository | null = null;
let loading: Promise<TaskRepository> | null = null;

function localRepository(): LocalStorageTaskRepository {
  const storage = typeof window === "undefined" ? null : window.localStorage;
  return new LocalStorageTaskRepository(storage);
}

async function buildRepository(): Promise<TaskRepository> {
  const local = localRepository();
  const kind = resolveStorageKind({
    dataSource: process.env.NEXT_PUBLIC_DATA_SOURCE,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (kind === "local") return local;

  try {
    const { createSupabaseTaskRepository } = await import("@/lib/storage/supabase-client");
    return createSupabaseTaskRepository(local);
  } catch {
    return local;
  }
}

/**
 * 公開 URL と anon key が揃い、DATA_SOURCE が local でないときだけ Supabase を読み込む。
 * キーが無いときは @supabase/supabase-js を import しない。
 */
export function createTaskRepository(): Promise<TaskRepository> {
  if (repository) return Promise.resolve(repository);
  if (!loading) {
    loading = buildRepository().then((created) => {
      repository = created;
      return created;
    });
  }
  return loading;
}
