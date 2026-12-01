import { describe, expect, it } from "vitest";
import { addDays, todayIso } from "@/lib/dates";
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

  it("keeps an empty memory copy when stored JSON cannot be parsed", async () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{");
    const repo = new LocalStorageTaskRepository(storage);
    expect(await repo.list()).toEqual([]);
    expect(repo.storageMode()).toBe("memory");
    expect(storage.getItem(STORAGE_KEY)).toBe("{");
  });
});
