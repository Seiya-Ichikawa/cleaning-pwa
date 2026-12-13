import { todayIso } from "@/lib/dates";
import type { TaskRepository } from "@/lib/storage/repository";
import type { CleaningTask, IsoDate, StorageMode, TaskInput, TaskStoreV1 } from "@/lib/types";
import {
  MAX_TASKS,
  TASK_LIMIT_MESSAGE,
  assertTaskInput,
  parseImportPayload,
  parseTaskStore,
} from "@/lib/validation";

export const STORAGE_KEY = "cleaning-pwa:v1";

export class LocalStorageTaskRepository implements TaskRepository {
  private memory: TaskStoreV1 = { version: 1, tasks: [] };
  private mode: StorageMode = "persistent";
  private loaded = false;

  constructor(private readonly storage: Storage | null) {}

  storageMode(): StorageMode {
    this.load();
    return this.mode;
  }

  async list(): Promise<CleaningTask[]> {
    this.load();
    return this.memory.tasks.map((task) => ({ ...task, cycle: { ...task.cycle } }));
  }

  async reload(): Promise<CleaningTask[]> {
    if (!(this.mode === "memory" && this.loaded)) {
      this.loaded = false;
      this.load();
    }
    return this.list();
  }

  async create(input: TaskInput): Promise<CleaningTask> {
    this.pullLatest();
    if (this.memory.tasks.length >= MAX_TASKS) {
      throw new Error(TASK_LIMIT_MESSAGE);
    }
    const checked = assertTaskInput(input, todayIso());
    const now = new Date().toISOString();
    const task: CleaningTask = {
      id: crypto.randomUUID(),
      name: checked.name,
      cycle: checked.cycle,
      lastCleanedOn: checked.lastCleanedOn,
      createdAt: now,
      updatedAt: now,
    };
    this.memory = { version: 1, tasks: [...this.memory.tasks, task] };
    this.persist();
    return { ...task, cycle: { ...task.cycle } };
  }

  async update(id: string, input: TaskInput): Promise<CleaningTask> {
    this.pullLatest();
    const checked = assertTaskInput(input, todayIso());
    const current = this.memory.tasks.find((task) => task.id === id);
    if (!current) throw new Error("タスクが見つかりません");
    const next: CleaningTask = {
      ...current,
      name: checked.name,
      cycle: checked.cycle,
      lastCleanedOn: checked.lastCleanedOn,
      updatedAt: new Date().toISOString(),
    };
    this.replace(next);
    return { ...next, cycle: { ...next.cycle } };
  }

  async delete(id: string): Promise<void> {
    this.pullLatest();
    const exists = this.memory.tasks.some((task) => task.id === id);
    if (!exists) throw new Error("タスクが見つかりません");
    this.memory = {
      version: 1,
      tasks: this.memory.tasks.filter((task) => task.id !== id),
    };
    this.persist();
  }

  async complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask> {
    this.pullLatest();
    const current = this.memory.tasks.find((task) => task.id === id);
    if (!current) throw new Error("タスクが見つかりません");
    return this.update(id, {
      name: current.name,
      cycle: current.cycle,
      lastCleanedOn: cleanedOn,
    });
  }

  async restore(tasks: readonly CleaningTask[]): Promise<void> {
    const parsed = parseImportPayload({ version: 1, tasks: [...tasks] });
    if (!parsed.ok) throw new Error(parsed.message);
    this.replaceAll(parsed.tasks);
  }

  /** Supabase 成功時のローカルキャッシュ更新。検証済みの配列だけを渡す。 */
  replaceAll(tasks: readonly CleaningTask[]) {
    this.load();
    this.memory = {
      version: 1,
      tasks: tasks.map((task) => ({ ...task, cycle: { ...task.cycle } })),
    };
    this.persist();
  }

  private replace(next: CleaningTask) {
    this.memory = {
      version: 1,
      tasks: this.memory.tasks.map((task) => (task.id === next.id ? next : task)),
    };
    this.persist();
  }

  /** 保存直前に他タブの内容を取り込む。メモリモードの内容は捨てない。 */
  private pullLatest() {
    if (this.mode === "memory" && this.loaded) return;
    this.loaded = false;
    this.load();
  }

  private load() {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.storage) {
      this.mode = "memory";
      return;
    }

    let raw: string | null;
    try {
      raw = this.storage.getItem(STORAGE_KEY);
    } catch {
      this.mode = "memory";
      return;
    }
    if (!raw) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      this.mode = "memory";
      return;
    }

    const result = parseTaskStore(parsed);
    if (!result.ok) {
      this.mode = "memory";
      return;
    }
    this.memory = { version: 1, tasks: result.tasks };
    if (result.dropped > 0) this.persist();
  }

  private persist() {
    if (!this.storage) {
      this.mode = "memory";
      return;
    }
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.memory));
      this.mode = "persistent";
    } catch {
      this.mode = "memory";
    }
  }
}
