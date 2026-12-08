import { todayIso } from "@/lib/dates";
import type { TaskRepository } from "@/lib/storage/repository";
import type { LocalStorageTaskRepository } from "@/lib/storage/local-storage-repository";
import type {
  CleaningTask,
  CycleUnit,
  IsoDate,
  StorageMode,
  TaskInput,
} from "@/lib/types";
import {
  MAX_TASKS,
  TASK_LIMIT_MESSAGE,
  assertTaskInput,
  parseImportPayload,
  parseStoredTask,
} from "@/lib/validation";

const WRITE_BLOCKED_MESSAGE =
  "クラウドに接続できないため、変更を保存できませんでした";

export class RemoteRequestError extends Error {
  readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "RemoteRequestError";
    this.code = code;
  }
}

export interface TaskWriteRow {
  id: string;
  name: string;
  cycle_interval: number;
  cycle_unit: CycleUnit;
  last_cleaned_on: IsoDate | null;
}

export interface RemoteTaskGateway {
  list(): Promise<unknown[]>;
  insert(row: TaskWriteRow): Promise<unknown>;
  insertMany(rows: TaskWriteRow[]): Promise<unknown[]>;
  update(id: string, row: Omit<TaskWriteRow, "id">): Promise<unknown>;
  remove(id: string): Promise<void>;
}

export interface AnonAuth {
  getSessionUserId(): Promise<string | null>;
  signInAnonymously(): Promise<string>;
}

type Phase = "unknown" | "local" | "remote" | "degraded";

function cloneTask(task: CleaningTask): CleaningTask {
  return { ...task, cycle: { ...task.cycle } };
}

export function mapTaskRow(value: unknown): CleaningTask | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  return parseStoredTask({
    id: row.id,
    name: row.name,
    cycle: { interval: row.cycle_interval, unit: row.cycle_unit },
    lastCleanedOn: row.last_cleaned_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function toWriteRow(task: Pick<CleaningTask, "id" | "name" | "cycle" | "lastCleanedOn">): TaskWriteRow {
  return {
    id: task.id,
    name: task.name,
    cycle_interval: task.cycle.interval,
    cycle_unit: task.cycle.unit,
    last_cleaned_on: task.lastCleanedOn,
  };
}

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof TypeError) return true;
  const message = error.message.toLowerCase();
  return (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("timeout")
  );
}

/** PostgREST の生メッセージは返さない。 */
export function toUserFacingError(error: unknown): Error {
  const code = error instanceof RemoteRequestError ? error.code : undefined;
  const message = error instanceof Error ? error.message : "";
  if (message.includes("TASK_LIMIT")) return new Error(TASK_LIMIT_MESSAGE);
  if (code === "23514") return new Error("入力が不正です");
  if (code === "PGRST116") return new Error("タスクが見つかりません");
  if (isNetworkError(error)) return new Error("クラウドに接続できませんでした");
  return new Error("保存できませんでした");
}

export class SupabaseTaskRepository implements TaskRepository {
  private snapshot: CleaningTask[] | null = null;
  private phase: Phase = "unknown";

  constructor(
    private readonly local: LocalStorageTaskRepository,
    private readonly auth: AnonAuth,
    private readonly remote: RemoteTaskGateway,
  ) {}

  storageMode(): StorageMode {
    if (this.phase === "remote") return "remote";
    if (this.phase === "degraded") return "degraded";
    return this.local.storageMode();
  }

  async reload(): Promise<CleaningTask[]> {
    if (this.phase === "unknown") return this.list();
    if (this.local.storageMode() === "persistent") {
      const tasks = await this.local.reload();
      this.snapshot = tasks;
      return tasks.map(cloneTask);
    }
    return this.list();
  }

  async list(): Promise<CleaningTask[]> {
    if (this.snapshot) return this.snapshot.map(cloneTask);
    try {
      const userId = await this.auth.getSessionUserId();
      if (!userId) {
        this.phase = "local";
        this.snapshot = await this.local.list();
        return this.snapshot.map(cloneTask);
      }
      const remoteTasks = await this.readRemote();
      this.local.replaceAll(remoteTasks);
      this.snapshot = remoteTasks;
      this.phase = "remote";
      return remoteTasks.map(cloneTask);
    } catch {
      this.phase = "degraded";
      this.snapshot = await this.local.list();
      return this.snapshot.map(cloneTask);
    }
  }

  async create(input: TaskInput): Promise<CleaningTask> {
    const checked = assertTaskInput(input, todayIso());
    await this.adoptLocalCache();
    await this.prepareWrite();
    if ((this.snapshot?.length ?? 0) >= MAX_TASKS) {
      throw new Error(TASK_LIMIT_MESSAGE);
    }
    const row = toWriteRow({
      id: crypto.randomUUID(),
      name: checked.name,
      cycle: checked.cycle,
      lastCleanedOn: checked.lastCleanedOn,
    });
    const task = await this.write(() => this.requireTask(this.remote.insert(row)));
    this.snapshot = [...(this.snapshot ?? []), task];
    this.local.replaceAll(this.snapshot);
    this.phase = "remote";
    return cloneTask(task);
  }

  async update(id: string, input: TaskInput): Promise<CleaningTask> {
    const checked = assertTaskInput(input, todayIso());
    await this.adoptLocalCache();
    await this.prepareWrite();
    if (!this.snapshot?.some((task) => task.id === id)) {
      throw new Error("タスクが見つかりません");
    }
    const task = await this.write(() =>
      this.requireTask(
        this.remote.update(id, {
          name: checked.name,
          cycle_interval: checked.cycle.interval,
          cycle_unit: checked.cycle.unit,
          last_cleaned_on: checked.lastCleanedOn,
        }),
      ),
    );
    this.snapshot = (this.snapshot ?? []).map((item) => (item.id === id ? task : item));
    this.local.replaceAll(this.snapshot);
    this.phase = "remote";
    return cloneTask(task);
  }

  async delete(id: string): Promise<void> {
    await this.adoptLocalCache();
    await this.prepareWrite();
    if (!this.snapshot?.some((task) => task.id === id)) {
      throw new Error("タスクが見つかりません");
    }
    await this.write(() => this.remote.remove(id));
    this.snapshot = (this.snapshot ?? []).filter((task) => task.id !== id);
    this.local.replaceAll(this.snapshot);
    this.phase = "remote";
  }

  async complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask> {
    await this.adoptLocalCache();
    await this.prepareWrite();
    const current = this.snapshot?.find((task) => task.id === id);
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
    const desired = parsed.tasks;

    let current: CleaningTask[];
    try {
      const userId = await this.auth.getSessionUserId();
      if (!userId) await this.auth.signInAnonymously();
      current = await this.readRemote();
    } catch {
      this.phase = "degraded";
      throw new Error(WRITE_BLOCKED_MESSAGE);
    }

    try {
      const desiredIds = new Set(desired.map((task) => task.id));
      for (const existing of current) {
        if (!desiredIds.has(existing.id)) {
          await this.write(() => this.remote.remove(existing.id));
        }
      }
      const currentIds = new Set(current.map((task) => task.id));
      const saved: CleaningTask[] = [];
      for (const task of desired) {
        const row = toWriteRow(task);
        const body = {
          name: row.name,
          cycle_interval: row.cycle_interval,
          cycle_unit: row.cycle_unit,
          last_cleaned_on: row.last_cleaned_on,
        };
        const next = currentIds.has(task.id)
          ? await this.write(() => this.requireTask(this.remote.update(task.id, body)))
          : await this.write(() => this.requireTask(this.remote.insert(row)));
        saved.push(next);
      }
      this.snapshot = saved;
      this.local.replaceAll(saved);
      this.phase = "remote";
    } catch (error) {
      try {
        const remoteTasks = await this.readRemote();
        this.snapshot = remoteTasks;
        this.local.replaceAll(remoteTasks);
        this.phase = "remote";
      } catch {
        this.phase = "degraded";
      }
      throw error;
    }
  }

  /** 他タブが LocalStorage に書いたキャッシュを、次の書き込みの土台にする。 */
  private async adoptLocalCache(): Promise<void> {
    if (this.phase === "unknown") return;
    if (this.local.storageMode() !== "persistent") return;
    this.snapshot = await this.local.reload();
  }

  private async prepareWrite(): Promise<void> {
    if (this.phase === "remote") return;
    try {
      let userId = await this.auth.getSessionUserId();
      if (!userId) {
        userId = await this.auth.signInAnonymously();
      }
      let remoteTasks = await this.readRemote();
      if (remoteTasks.length === 0) {
        const source = this.snapshot ?? (await this.local.list());
        const batch = source.slice(0, MAX_TASKS).map(toWriteRow);
        if (batch.length > 0) {
          remoteTasks = await this.readRows(this.remote.insertMany(batch));
        }
      }
      this.local.replaceAll(remoteTasks);
      this.snapshot = remoteTasks;
      this.phase = "remote";
    } catch (error) {
      const mapped = toUserFacingError(error);
      if (
        mapped.message === TASK_LIMIT_MESSAGE ||
        mapped.message === "入力が不正です" ||
        mapped.message === "タスクが見つかりません"
      ) {
        throw mapped;
      }
      this.phase = "degraded";
      throw new Error(WRITE_BLOCKED_MESSAGE);
    }
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw toUserFacingError(error);
    }
  }

  private async readRemote(): Promise<CleaningTask[]> {
    return this.readRows(this.remote.list());
  }

  private async readRows(request: Promise<unknown[]>): Promise<CleaningTask[]> {
    const rows = await request;
    const tasks: CleaningTask[] = [];
    for (const row of rows) {
      const task = mapTaskRow(row);
      if (task) tasks.push(task);
    }
    if (rows.length > 0 && tasks.length === 0) {
      throw new RemoteRequestError("invalid rows");
    }
    return tasks;
  }

  private async requireTask(request: Promise<unknown>): Promise<CleaningTask> {
    const task = mapTaskRow(await request);
    if (!task) throw new RemoteRequestError("invalid row");
    return task;
  }
}
