import { describe, expect, it } from "vitest";
import { addDays, todayIso } from "@/lib/dates";
import { resolveStorageKind } from "@/lib/storage/data-source";
import {
  LocalStorageTaskRepository,
  STORAGE_KEY,
} from "@/lib/storage/local-storage-repository";
import {
  RemoteRequestError,
  SupabaseTaskRepository,
  mapTaskRow,
  toUserFacingError,
  type AnonAuth,
  type RemoteTaskGateway,
  type TaskWriteRow,
} from "@/lib/storage/supabase-repository";
import { TASK_LIMIT_MESSAGE } from "@/lib/validation";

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

function stamp(row: TaskWriteRow, updatedAt = "2026-01-02T00:00:00.000Z") {
  return {
    ...row,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: updatedAt,
  };
}

function harness(options?: { session?: string | null; failList?: boolean }) {
  const storage = new MemoryStorage();
  const local = new LocalStorageTaskRepository(storage);
  const calls: string[] = [];
  let session = options?.session ?? null;
  const rows: ReturnType<typeof stamp>[] = [];
  const auth: AnonAuth = {
    async getSessionUserId() {
      calls.push("getSession");
      if (options?.failList && calls.filter((call) => call === "getSession").length === 1) {
        throw new TypeError("Failed to fetch");
      }
      return session;
    },
    async signInAnonymously() {
      calls.push("signIn");
      session = "user-1";
      return session;
    },
  };
  const remote: RemoteTaskGateway = {
    async list() {
      calls.push("list");
      if (options?.failList) throw new TypeError("Failed to fetch");
      return rows.map((row) => ({ ...row }));
    },
    async insert(row) {
      calls.push("insert");
      if (rows.length >= 50) throw new RemoteRequestError("TASK_LIMIT", "P0001");
      const saved = stamp(row);
      rows.push(saved);
      return saved;
    },
    async insertMany(batch) {
      calls.push("insertMany");
      const saved = batch.map((row) => stamp(row));
      rows.push(...saved);
      return saved.map((row) => ({ ...row }));
    },
    async update(id, row) {
      calls.push("update");
      const index = rows.findIndex((item) => item.id === id);
      if (index < 0) throw new RemoteRequestError("missing", "PGRST116");
      const saved = stamp(
        {
          id,
          name: row.name,
          cycle_interval: row.cycle_interval,
          cycle_unit: row.cycle_unit,
          last_cleaned_on: row.last_cleaned_on,
        },
        "2026-01-03T00:00:00.000Z",
      );
      rows[index] = saved;
      return saved;
    },
    async remove(id) {
      calls.push("remove");
      const index = rows.findIndex((item) => item.id === id);
      if (index < 0) throw new RemoteRequestError("missing", "PGRST116");
      rows.splice(index, 1);
    },
  };
  return {
    storage,
    local,
    calls,
    rows,
    remote,
    auth,
    repo: new SupabaseTaskRepository(local, auth, remote),
  };
}

describe("resolveStorageKind", () => {
  it("stays on local storage unless both public values exist", () => {
    expect(resolveStorageKind({})).toBe("local");
    expect(
      resolveStorageKind({
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
        dataSource: "local",
      }),
    ).toBe("local");
    expect(
      resolveStorageKind({
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon",
      }),
    ).toBe("supabase");
  });
});

describe("mapTaskRow and errors", () => {
  it("maps a database row and hides raw remote errors", () => {
    const task = mapTaskRow({
      id: "11111111-1111-4111-8111-111111111111",
      name: "浴室",
      cycle_interval: 2,
      cycle_unit: "week",
      last_cleaned_on: "2026-01-01",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
    });
    expect(task).toMatchObject({
      name: "浴室",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: "2026-01-01",
    });
    expect(mapTaskRow({ name: "<b>bad</b>" })).toBeNull();
    expect(toUserFacingError(new RemoteRequestError("TASK_LIMIT")).message).toBe(
      TASK_LIMIT_MESSAGE,
    );
    expect(toUserFacingError(new RemoteRequestError("duplicate key", "23505")).message).toBe(
      "保存できませんでした",
    );
    expect(toUserFacingError(new TypeError("Failed to fetch")).message).toBe(
      "クラウドに接続できませんでした",
    );
  });
});

describe("SupabaseTaskRepository", () => {
  it("shows local tasks without signing in when no session exists", async () => {
    const { repo, local, calls } = harness();
    await local.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: addDays(todayIso(), -3),
    });
    const tasks = await repo.list();
    expect(tasks.map((task) => task.name)).toEqual(["浴室"]);
    expect(repo.storageMode()).toBe("persistent");
    await repo.list();
    expect(calls).toEqual(["getSession"]);
  });

  it("replaces the local cache from the remote rows when a session exists", async () => {
    const { repo, local, rows, storage, calls } = harness({ session: "user-1" });
    await local.create({
      name: "古いタスク",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    rows.push(
      stamp({
        id: "22222222-2222-4222-8222-222222222222",
        name: "台所",
        cycle_interval: 3,
        cycle_unit: "day",
        last_cleaned_on: todayIso(),
      }),
    );
    const tasks = await repo.list();
    expect(tasks.map((task) => task.name)).toEqual(["台所"]);
    expect(repo.storageMode()).toBe("remote");
    const cached = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as {
      tasks: { name: string }[];
    };
    expect(cached.tasks.map((task) => task.name)).toEqual(["台所"]);
    expect(calls).not.toContain("signIn");
  });

  it("keeps the local cache and blocks writes when the remote read fails", async () => {
    const { repo, local, calls } = harness({ session: "user-1", failList: true });
    const created = await local.create({
      name: "窓",
      cycle: { interval: 1, unit: "month" },
      lastCleanedOn: null,
    });
    const tasks = await repo.list();
    expect(tasks.map((task) => task.id)).toEqual([created.id]);
    expect(repo.storageMode()).toBe("degraded");
    await expect(
      repo.create({
        name: "追加",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: null,
      }),
    ).rejects.toThrow("クラウドに接続できないため、変更を保存できませんでした");
    expect(calls).not.toContain("insert");
    expect(await local.list()).toHaveLength(1);
  });

  it("signs in once, imports local tasks, and then stores the new task", async () => {
    const { repo, local, calls, rows } = harness();
    const existing = await local.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    const created = await repo.create({
      name: "台所",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: todayIso(),
    });
    expect(calls.filter((call) => call === "signIn")).toEqual(["signIn"]);
    expect(rows.map((row) => row.id)).toEqual([existing.id, created.id]);
    expect(calls.filter((call) => call === "list")).toEqual(["list"]);
    const again = await repo.create({
      name: "玄関",
      cycle: { interval: 1, unit: "month" },
      lastCleanedOn: null,
    });
    expect(calls.filter((call) => call === "signIn")).toEqual(["signIn"]);
    expect(calls.filter((call) => call === "list")).toEqual(["list"]);
    expect(again.name).toBe("玄関");
    expect((await repo.list()).map((task) => task.name)).toEqual(["浴室", "台所", "玄関"]);
  });

  it("does not import when the remote account already has tasks", async () => {
    const { repo, local, rows, calls } = harness();
    await local.create({
      name: "手元だけ",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    rows.push(
      stamp({
        id: "33333333-3333-4333-8333-333333333333",
        name: "クラウド",
        cycle_interval: 1,
        cycle_unit: "week",
        last_cleaned_on: null,
      }),
    );
    const created = await repo.create({
      name: "追加",
      cycle: { interval: 1, unit: "day" },
      lastCleanedOn: null,
    });
    expect(calls).not.toContain("insertMany");
    expect(rows.map((row) => row.name)).toEqual(["クラウド", created.name]);
  });

  it("rejects the 51st task before inserting it", async () => {
    const { repo, rows, calls } = harness({ session: "user-1" });
    for (let index = 0; index < 50; index += 1) {
      rows.push(
        stamp({
          id: crypto.randomUUID(),
          name: `場所${index + 1}`,
          cycle_interval: 1,
          cycle_unit: "week",
          last_cleaned_on: todayIso(),
        }),
      );
    }
    await repo.list();
    await expect(
      repo.create({
        name: "追加",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: todayIso(),
      }),
    ).rejects.toThrow(TASK_LIMIT_MESSAGE);
    expect(calls).not.toContain("insert");
  });

  it("updates, completes, and deletes only the selected task", async () => {
    const { repo, calls } = harness({ session: "user-1" });
    const created = await repo.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: addDays(todayIso(), -10),
    });
    const cleanedOn = addDays(todayIso(), -1);
    const completed = await repo.complete(created.id, cleanedOn);
    expect(completed.lastCleanedOn).toBe(cleanedOn);
    const updated = await repo.update(created.id, {
      name: "洗面所",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: cleanedOn,
    });
    expect(updated.name).toBe("洗面所");
    await repo.delete(created.id);
    expect(await repo.list()).toEqual([]);
    expect(calls.filter((call) => call === "list")).toEqual(["list"]);
  });

  it("replaces remote rows with a backup and keeps the previous rows when the file is invalid", async () => {
    const { repo, rows, calls } = harness({ session: "user-1" });
    await repo.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    const now = new Date().toISOString();
    await repo.restore([
      {
        id: "44444444-4444-4444-8444-444444444444",
        name: "玄関",
        cycle: { interval: 1, unit: "month" },
        lastCleanedOn: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    expect(rows.map((row) => row.name)).toEqual(["玄関"]);
    expect((await repo.list()).map((task) => task.name)).toEqual(["玄関"]);
    const callsBefore = calls.length;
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
    expect(calls).toHaveLength(callsBefore);
    expect(rows.map((row) => row.name)).toEqual(["玄関"]);
  });

  it("keeps a task that another tab saved before this tab updates", async () => {
    const { repo, storage, remote } = harness({ session: "user-1" });
    const created = await repo.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    const other = new SupabaseTaskRepository(
      new LocalStorageTaskRepository(storage),
      {
        async getSessionUserId() {
          return "user-1";
        },
        async signInAnonymously() {
          return "user-1";
        },
      },
      remote,
    );
    await other.list();
    await other.create({
      name: "台所",
      cycle: { interval: 1, unit: "day" },
      lastCleanedOn: null,
    });
    await repo.update(created.id, {
      name: "洗面所",
      cycle: created.cycle,
      lastCleanedOn: null,
    });
    expect((await repo.list()).map((task) => task.name).sort()).toEqual(["台所", "洗面所"]);
  });

  it("does not sign in when the input is invalid", async () => {
    const { repo, calls } = harness();
    await expect(
      repo.create({
        name: "   ",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: null,
      }),
    ).rejects.toThrow("タスク名は1〜40文字にしてください");
    expect(calls).not.toContain("signIn");
  });
});
