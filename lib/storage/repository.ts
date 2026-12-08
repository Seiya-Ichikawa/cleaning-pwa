import type { IsoDate, StorageMode, TaskInput, CleaningTask } from "@/lib/types";

/**
 * LocalStorage と Supabase は同じインターフェースで切り替える。
 * 遠隔の行だけが user_id を持ち、ドメイン型には持たせない。
 */
export interface TaskRepository {
  list(): Promise<CleaningTask[]>;
  /** 他タブが書いた LocalStorage を読み直す。編集画面では呼ばない。 */
  reload(): Promise<CleaningTask[]>;
  create(input: TaskInput): Promise<CleaningTask>;
  update(id: string, input: TaskInput): Promise<CleaningTask>;
  delete(id: string): Promise<void>;
  complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask>;
  /** 検証済みの全件で入れ替える。Supabase ではそのユーザーの行も入れ替える。 */
  restore(tasks: readonly CleaningTask[]): Promise<void>;
  storageMode(): StorageMode;
}
