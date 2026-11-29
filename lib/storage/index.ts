import { LocalStorageTaskRepository } from "@/lib/storage/local-storage-repository";
import type { TaskRepository } from "@/lib/storage/repository";

let repository: TaskRepository | null = null;

/**
 * 第1段階は常に LocalStorage。環境変数は読まない。
 * Supabase 用のパッケージも読み込まない。
 */
export function createTaskRepository(): TaskRepository {
  if (!repository) {
    const storage = typeof window === "undefined" ? null : window.localStorage;
    repository = new LocalStorageTaskRepository(storage);
  }
  return repository;
}
