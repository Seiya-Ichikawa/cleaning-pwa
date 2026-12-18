import { describe, expect, it } from "vitest";
import { todayIso } from "@/lib/dates";
import {
  LocalStorageTaskRepository,
  STORAGE_KEY,
} from "@/lib/storage/local-storage-repository";
import { SHARED_TASKS_KEY, SHARE_SESSION_KEY } from "@/lib/storage/share-session";
import { SharedSpaceTaskRepository } from "@/lib/storage/shared-space-repository";
import {
  RemoteRequestError,
  SupabaseTaskRepository,
  type AnonAuth,
  type RemoteTaskGateway,
  type TaskWriteRow,
} from "@/lib/storage/supabase-repository";
import { SupabaseWorkspaceRepository } from "@/lib/storage/workspace-repository";
import type { SpaceTaskWriteRow } from "@/lib/storage/shared-space-repository";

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

function harness() {
  const storage = new MemoryStorage();
  const personalLocal = new LocalStorageTaskRepository(storage, STORAGE_KEY);
  const sharedLocal = new LocalStorageTaskRepository(storage, SHARED_TASKS_KEY);
  let session: string | null = null;
  const personalRows: ReturnType<typeof stamp>[] = [];
  const sharedRows: ReturnType<typeof stamp>[] = [];
  let spaceId: string | null = null;
  let code = "ab3d-k92m-x4q2";
  const calls: string[] = [];

  const auth: AnonAuth = {
    async getSessionUserId() {
      calls.push("getSession");
      return session;
    },
    async signInAnonymously() {
      calls.push("signIn");
      session = "user-1";
      return session;
    },
  };

  const personalRemote: RemoteTaskGateway = {
    async list() {
      calls.push("personalList");
      return personalRows.map((row) => ({ ...row }));
    },
    async insert(row) {
      const saved = stamp(row);
      personalRows.push(saved);
      return saved;
    },
    async insertMany(batch) {
      calls.push("insertMany");
      const saved = batch.map((row) => stamp(row));
      personalRows.push(...saved);
      return saved.map((row) => ({ ...row }));
    },
    async update(id, row) {
      const index = personalRows.findIndex((item) => item.id === id);
      const saved = stamp({ id, ...row });
      personalRows[index] = saved;
      return saved;
    },
    async remove(id) {
      const index = personalRows.findIndex((item) => item.id === id);
      personalRows.splice(index, 1);
    },
  };

  const sharedRemote = {
    async list() {
      calls.push("sharedList");
      return sharedRows.map((row) => ({ ...row }));
    },
    async insert(row: SpaceTaskWriteRow) {
      const saved = stamp(row);
      sharedRows.push(saved);
      return saved;
    },
    async update(id: string, row: Omit<TaskWriteRow, "id">) {
      const index = sharedRows.findIndex((item) => item.id === id);
      const saved = stamp({ id, ...row });
      sharedRows[index] = saved;
      return saved;
    },
    async remove(id: string) {
      const index = sharedRows.findIndex((item) => item.id === id);
      sharedRows.splice(index, 1);
    },
  };

  const share = {
    async currentSpaceId() {
      calls.push("currentSpace");
      return spaceId;
    },
    async createSpace(copyPersonal: boolean) {
      calls.push(copyPersonal ? "createCopy" : "createEmpty");
      spaceId = "22222222-2222-4222-8222-222222222222";
      if (copyPersonal) {
        for (const row of personalRows) {
          sharedRows.push(
            stamp({
              id: crypto.randomUUID(),
              name: row.name,
              cycle_interval: row.cycle_interval,
              cycle_unit: row.cycle_unit,
              last_cleaned_on: row.last_cleaned_on,
            }),
          );
        }
      }
      return { spaceId, code };
    },
    async joinSpace(raw: string) {
      calls.push("join");
      if (raw !== code && raw !== "zzzz-zzzz-zzzz") {
        throw new RemoteRequestError("INVALID_CODE");
      }
      if (raw === "zzzz-zzzz-zzzz") {
        throw new RemoteRequestError("INVALID_CODE");
      }
      spaceId = "33333333-3333-4333-8333-333333333333";
      return { spaceId };
    },
    async rotateCode() {
      calls.push("rotate");
      code = "mnpq-rstu-wxyz";
      return { code };
    },
    async leaveSpace() {
      calls.push("leave");
      spaceId = null;
      sharedRows.splice(0, sharedRows.length);
    },
  };

  const personal = new SupabaseTaskRepository(personalLocal, auth, personalRemote);
  const shared = new SharedSpaceTaskRepository(sharedLocal, sharedRemote);
  const repo = new SupabaseWorkspaceRepository(
    storage,
    personal,
    shared,
    auth,
    share,
  );

  return {
    storage,
    personalLocal,
    personalRows,
    sharedRows,
    calls,
    repo,
    auth,
  };
}

describe("SupabaseWorkspaceRepository", () => {
  it("imports personal tasks before creating a shared space and keeps the personal cache", async () => {
    const { repo, personalLocal, storage, calls, personalRows } = harness();
    await personalLocal.create({
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: todayIso(),
    });

    await repo.list();
    expect(calls).not.toContain("signIn");

    const session = await repo.createShare(true);
    expect(session.code).toBe("ab3d-k92m-x4q2");
    expect(calls).toContain("signIn");
    expect(calls).toContain("insertMany");
    expect(personalRows.map((row) => row.name)).toEqual(["浴室"]);
    expect(repo.viewMode()).toBe("shared");
    expect((await repo.list()).map((task) => task.name)).toEqual(["浴室"]);

    const personalCache = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as {
      tasks: { name: string }[];
    };
    expect(personalCache.tasks.map((task) => task.name)).toEqual(["浴室"]);
    expect(storage.getItem(SHARED_TASKS_KEY)).toContain("浴室");
  });

  it("switches back to personal tasks without mixing shared rows", async () => {
    const { repo, personalLocal } = harness();
    await personalLocal.create({
      name: "個人の窓",
      cycle: { interval: 1, unit: "month" },
      lastCleanedOn: null,
    });
    await repo.createShare(false);
    await repo.create({
      name: "共有の台所",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: null,
    });
    expect((await repo.list()).map((task) => task.name)).toEqual(["共有の台所"]);

    const personal = await repo.showPersonal();
    expect(personal.map((task) => task.name)).toEqual(["個人の窓"]);
    expect(repo.viewMode()).toBe("personal");
    expect(repo.shareSession()?.spaceId).toBeTruthy();
  });

  it("rejects an invalid share code before signing in", async () => {
    const { repo, calls } = harness();
    await expect(repo.joinShare("bad")).rejects.toThrow("合言葉の形式が正しくありません");
    expect(calls).not.toContain("signIn");
    expect(calls).not.toContain("join");
  });

  it("maps an unknown code to a user-facing error", async () => {
    const { repo } = harness();
    await expect(repo.joinShare("zzzz-zzzz-zzzz")).rejects.toThrow("合言葉が正しくありません");
  });

  it("maps a network failure during share setup to a user-facing error", async () => {
    const { repo, auth } = harness();
    auth.getSessionUserId = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(repo.createShare(false)).rejects.toThrow(
      "クラウドに接続できないため、変更を保存できませんでした",
    );
  });

  it("clears shared state after leaving and restores personal mode", async () => {
    const { repo, storage } = harness();
    await repo.createShare(false);
    await repo.leaveShare();
    expect(repo.viewMode()).toBe("personal");
    expect(repo.shareSession()).toBeNull();
    expect(storage.getItem(SHARE_SESSION_KEY)).toBeNull();
  });
});
