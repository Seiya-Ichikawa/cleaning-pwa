import { describe, expect, it } from "vitest";
import { addDays, todayIso } from "@/lib/dates";
import { TASK_LIMIT_MESSAGE } from "@/lib/validation";
import {
  LocalStorageTaskRepository,
  STORAGE_KEY,
} from "@/lib/storage/local-storage-repository";

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.get(key) ?? null;
  }

  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

describe("LocalStorageTaskRepository", () => {
  it("round-trips a task and resets cleanliness by completing it", async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageTaskRepository(storage);
    const earlier = addDays(todayIso(), -20);
    const completedOn = addDays(todayIso(), -3);
    const created = await repo.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: earlier,
    });
    const completed = await repo.complete(created.id, completedOn);
    expect(completed.lastCleanedOn).toBe(completedOn);

    const reloaded = new LocalStorageTaskRepository(storage);
    const tasks = await reloaded.list();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.lastCleanedOn).toBe(completedOn);
    expect(reloaded.storageMode()).toBe("persistent");
  });

  it("keeps working in memory when storage writes fail", async () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new Error("quota");
    };
    const repo = new LocalStorageTaskRepository(storage);
    const created = await repo.create({
      name: "窓",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: addDays(todayIso(), -7),
    });
    expect(repo.storageMode()).toBe("memory");
    expect(await repo.list()).toEqual([
      expect.objectContaining({ id: created.id, name: "窓" }),
    ]);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("updates a task and deletes it from storage", async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageTaskRepository(storage);
    const created = await repo.create({
      name: "窓",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: addDays(todayIso(), -7),
    });
    const cleanedOn = addDays(todayIso(), -1);
    const updated = await repo.update(created.id, {
      name: "網戸",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: cleanedOn,
    });
    expect(updated).toMatchObject({
      id: created.id,
      name: "網戸",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: cleanedOn,
    });

    await repo.delete(created.id);
    const reloaded = new LocalStorageTaskRepository(storage);
    expect(await reloaded.list()).toEqual([]);
    expect(reloaded.storageMode()).toBe("persistent");
  });

  it("rejects a task after 50 already exist", async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageTaskRepository(storage);
    const now = new Date().toISOString();
    repo.replaceAll(
      Array.from({ length: 50 }, (_, index) => ({
        id: crypto.randomUUID(),
        name: `場所${index + 1}`,
        cycle: { interval: 1, unit: "week" as const },
        lastCleanedOn: todayIso(),
        createdAt: now,
        updatedAt: now,
      })),
    );
    await expect(
      repo.create({
        name: "追加",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: todayIso(),
      }),
    ).rejects.toThrow(TASK_LIMIT_MESSAGE);
    expect(await repo.list()).toHaveLength(50);
  });

  it("keeps another tab's task when this tab saves afterwards", async () => {
    const storage = new MemoryStorage();
    const first = new LocalStorageTaskRepository(storage);
    const second = new LocalStorageTaskRepository(storage);
    await first.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: todayIso(),
    });
    await second.create({
      name: "台所",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: todayIso(),
    });
    await first.create({
      name: "玄関",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: todayIso(),
    });
    const names = (await new LocalStorageTaskRepository(storage).list())
      .map((task) => task.name)
      .sort();
    expect(names).toEqual(["台所", "浴室", "玄関"]);
  });

  it("replaces every task from a backup and rejects a broken one", async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageTaskRepository(storage);
    await repo.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: todayIso(),
    });
    const now = new Date().toISOString();
    await repo.restore([
      {
        id: "44444444-4444-4444-8444-444444444444",
        name: "玄関",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    expect((await repo.list()).map((task) => task.name)).toEqual(["玄関"]);
    await expect(
      repo.restore([
        {
          id: "55555555-5555-4555-8555-555555555555",
          name: " ",
          cycle: { interval: 1, unit: "week" },
          lastCleanedOn: null,
          createdAt: now,
          updatedAt: now,
        },
      ]),
    ).rejects.toThrow("読み込めないファイルです");
    expect((await repo.list()).map((task) => task.name)).toEqual(["玄関"]);
  });

  it("keeps an empty memory copy when stored JSON cannot be parsed", async () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{");
    const repo = new LocalStorageTaskRepository(storage);
    expect(await repo.list()).toEqual([]);
    expect(repo.storageMode()).toBe("memory");
    expect(storage.getItem(STORAGE_KEY)).toBe("{");
  });
});
