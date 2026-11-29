import type { IsoDate, StorageMode, TaskInput, CleaningTask } from "@/lib/types";

/**
 * 第1段階は LocalStorage 実装だけを使う。
 * 第2段階では同じインターフェースの Supabase 実装に差し替える。
 * 遠隔の行だけが user_id を持ち、ドメイン型には持たせない。
 */
export interface TaskRepository {
  list(): Promise<CleaningTask[]>;
  create(input: TaskInput): Promise<CleaningTask>;
  update(id: string, input: TaskInput): Promise<CleaningTask>;
  delete(id: string): Promise<void>;
  complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask>;
  storageMode(): StorageMode;
}
