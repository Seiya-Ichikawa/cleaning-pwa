import { todayIso } from "@/lib/dates";
import type { TaskRepository } from "@/lib/storage/repository";
import type { LocalStorageTaskRepository } from "@/lib/storage/local-storage-repository";
import {
  RemoteRequestError,
  mapTaskRow,
  toUserFacingError,
  type TaskWriteRow,
} from "@/lib/storage/supabase-repository";
import type { CleaningTask, IsoDate, StorageMode, TaskInput } from "@/lib/types";
import {
  MAX_TASKS,
  TASK_LIMIT_MESSAGE,
  assertTaskInput,
} from "@/lib/validation";

const WRITE_BLOCKED_MESSAGE =
  "クラウドに接続できないため、変更を保存できませんでした";

export interface SpaceTaskWriteRow extends TaskWriteRow {
  space_id: string;
}

export interface SharedTaskGateway {
  list(): Promise<unknown[]>;
  insert(row: SpaceTaskWriteRow): Promise<unknown>;
  update(id: string, row: Omit<TaskWriteRow, "id">): Promise<unknown>;
  remove(id: string): Promise<void>;
}

function cloneTask(task: CleaningTask): CleaningTask {
  return { ...task, cycle: { ...task.cycle } };
}

function toWriteRow(
  spaceId: string,
  task: Pick<CleaningTask, "id" | "name" | "cycle" | "lastCleanedOn">,
): SpaceTaskWriteRow {
  return {
    id: task.id,
    space_id: spaceId,
    name: task.name,
    cycle_interval: task.cycle.interval,
    cycle_unit: task.cycle.unit,
    last_cleaned_on: task.lastCleanedOn,
  };
}

export class SharedSpaceTaskRepository implements TaskRepository {
  private snapshot: CleaningTask[] | null = null;
  private phase: "unknown" | "remote" | "degraded" = "unknown";
  private spaceId: string | null = null;

  constructor(
    private readonly cache: LocalStorageTaskRepository,
    private readonly remote: SharedTaskGateway,
  ) {}

  setSpaceId(spaceId: string | null): void {
    if (this.spaceId !== spaceId) {
      this.snapshot = null;
      this.phase = "unknown";
    }
    this.spaceId = spaceId;
  }

  storageMode(): StorageMode {
    if (this.phase === "degraded") return "degraded";
    if (this.phase === "remote") return "remote";
    return this.cache.storageMode();
  }

  async reload(): Promise<CleaningTask[]> {
    this.snapshot = null;
    return this.list();
  }

  async list(): Promise<CleaningTask[]> {
    if (!this.spaceId) return [];
    try {
      const tasks = await this.readRemote();
      this.cache.replaceAll(tasks);
      this.snapshot = tasks;
      this.phase = "remote";
      return tasks.map(cloneTask);
    } catch {
      this.phase = "degraded";
      this.snapshot = await this.cache.list();
      return this.snapshot.map(cloneTask);
    }
  }

  async create(input: TaskInput): Promise<CleaningTask> {
    const checked = assertTaskInput(input, todayIso());
    await this.prepareWrite();
    if ((this.snapshot?.length ?? 0) >= MAX_TASKS) {
      throw new Error(TASK_LIMIT_MESSAGE);
    }
    const spaceId = this.requireSpaceId();
    const row = toWriteRow(spaceId, {
      id: crypto.randomUUID(),
      name: checked.name,
      cycle: checked.cycle,
      lastCleanedOn: checked.lastCleanedOn,
    });
    const task = await this.write(() => this.requireTask(this.remote.insert(row)));
    this.snapshot = [...(this.snapshot ?? []), task];
    this.cache.replaceAll(this.snapshot);
    this.phase = "remote";
    return cloneTask(task);
  }

  async update(id: string, input: TaskInput): Promise<CleaningTask> {
    const checked = assertTaskInput(input, todayIso());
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
    this.cache.replaceAll(this.snapshot);
    this.phase = "remote";
    return cloneTask(task);
  }

  async delete(id: string): Promise<void> {
    await this.prepareWrite();
    if (!this.snapshot?.some((task) => task.id === id)) {
      throw new Error("タスクが見つかりません");
    }
    await this.write(() => this.remote.remove(id));
    this.snapshot = (this.snapshot ?? []).filter((task) => task.id !== id);
    this.cache.replaceAll(this.snapshot);
    this.phase = "remote";
  }

  async complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask> {
    await this.prepareWrite();
    const current = this.snapshot?.find((task) => task.id === id);
    if (!current) throw new Error("タスクが見つかりません");
    return this.update(id, {
      name: current.name,
      cycle: current.cycle,
      lastCleanedOn: cleanedOn,
    });
  }

  clearCache(): void {
    this.snapshot = [];
    this.phase = "unknown";
    this.cache.replaceAll([]);
  }

  private requireSpaceId(): string {
    if (!this.spaceId) throw new Error("共有スペースに参加していません");
    return this.spaceId;
  }

  private async prepareWrite(): Promise<void> {
    this.requireSpaceId();
    if (this.phase === "remote" && this.snapshot) return;
    try {
      const tasks = await this.readRemote();
      this.cache.replaceAll(tasks);
      this.snapshot = tasks;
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
    const rows = await this.remote.list();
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
