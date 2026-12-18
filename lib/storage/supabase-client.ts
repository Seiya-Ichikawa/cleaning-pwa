import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { LocalStorageTaskRepository } from "@/lib/storage/local-storage-repository";
import { parseJoinSpaceResult } from "@/lib/storage/join-rpc";
import { SHARED_TASKS_KEY } from "@/lib/storage/share-session";
import {
  SharedSpaceTaskRepository,
  type SharedTaskGateway,
  type SpaceTaskWriteRow,
} from "@/lib/storage/shared-space-repository";
import { normalizeSupabaseUrl } from "@/lib/storage/supabase-url";
import type { TaskRepository } from "@/lib/storage/repository";
import {
  RemoteRequestError,
  SupabaseTaskRepository,
  type AnonAuth,
  type RemoteTaskGateway,
  type TaskWriteRow,
} from "@/lib/storage/supabase-repository";
import {
  SupabaseWorkspaceRepository,
  type ShareGateway,
} from "@/lib/storage/workspace-repository";

const TASK_COLUMNS =
  "id, name, cycle_interval, cycle_unit, last_cleaned_on, created_at, updated_at";

let browserClient: SupabaseClient | null = null;

function throwIfError(error: { message: string; code?: string } | null): void {
  if (!error) return;
  throw new RemoteRequestError(error.message, error.code);
}

export function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase の公開設定がありません");
  }
  browserClient = createClient(normalizeSupabaseUrl(url), key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return browserClient;
}

function createAuth(client: SupabaseClient): AnonAuth {
  return {
    async getSessionUserId() {
      const { data, error } = await client.auth.getSession();
      if (error) throw new RemoteRequestError(error.message, error.code);
      return data.session?.user.id ?? null;
    },
    async signInAnonymously() {
      const { data, error } = await client.auth.signInAnonymously();
      if (error || !data.user) {
        throw new RemoteRequestError(error?.message ?? "sign-in failed", error?.code);
      }
      return data.user.id;
    },
  };
}

function createGateway(client: SupabaseClient): RemoteTaskGateway {
  return {
    async list() {
      const { data, error } = await client.from("tasks").select(TASK_COLUMNS);
      throwIfError(error);
      return data ?? [];
    },
    async insert(row: TaskWriteRow) {
      const { data, error } = await client
        .from("tasks")
        .insert(row)
        .select(TASK_COLUMNS)
        .single();
      throwIfError(error);
      return data;
    },
    async insertMany(rows: TaskWriteRow[]) {
      const { data, error } = await client.from("tasks").insert(rows).select(TASK_COLUMNS);
      throwIfError(error);
      return data ?? [];
    },
    async update(id, row) {
      const { data, error } = await client
        .from("tasks")
        .update(row)
        .eq("id", id)
        .select(TASK_COLUMNS)
        .single();
      throwIfError(error);
      return data;
    },
    async remove(id) {
      const { error, count } = await client
        .from("tasks")
        .delete({ count: "exact" })
        .eq("id", id);
      throwIfError(error);
      if (!count) throw new RemoteRequestError("missing", "PGRST116");
    },
  };
}

function readRpcRecord(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== "object") {
    throw new RemoteRequestError("invalid rpc");
  }
  return data as Record<string, unknown>;
}

function createShareGateway(client: SupabaseClient): ShareGateway {
  return {
    async currentSpaceId() {
      const { data, error } = await client.rpc("current_shared_space");
      throwIfError(error);
      return typeof data === "string" ? data : null;
    },
    async createSpace(copyPersonal) {
      const { data, error } = await client.rpc("create_shared_space", {
        copy_personal: copyPersonal,
      });
      throwIfError(error);
      const record = readRpcRecord(data);
      if (typeof record.space_id !== "string" || typeof record.code !== "string") {
        throw new RemoteRequestError("invalid rpc");
      }
      return { spaceId: record.space_id, code: record.code };
    },
    async joinSpace(code) {
      const { data, error } = await client.rpc("join_shared_space", { code });
      throwIfError(error);
      return parseJoinSpaceResult(data);
    },
    async rotateCode() {
      const { data, error } = await client.rpc("rotate_shared_space_code");
      throwIfError(error);
      const record = readRpcRecord(data);
      if (typeof record.code !== "string") {
        throw new RemoteRequestError("invalid rpc");
      }
      return { code: record.code };
    },
    async leaveSpace() {
      const { error } = await client.rpc("leave_shared_space");
      throwIfError(error);
    },
  };
}

function createSharedGateway(client: SupabaseClient): SharedTaskGateway {
  return {
    async list() {
      const { data, error } = await client.from("space_tasks").select(TASK_COLUMNS);
      throwIfError(error);
      return data ?? [];
    },
    async insert(row: SpaceTaskWriteRow) {
      const { data, error } = await client
        .from("space_tasks")
        .insert(row)
        .select(TASK_COLUMNS)
        .single();
      throwIfError(error);
      return data;
    },
    async update(id, row) {
      const { data, error } = await client
        .from("space_tasks")
        .update(row)
        .eq("id", id)
        .select(TASK_COLUMNS)
        .single();
      throwIfError(error);
      return data;
    },
    async remove(id) {
      const { error, count } = await client
        .from("space_tasks")
        .delete({ count: "exact" })
        .eq("id", id);
      throwIfError(error);
      if (!count) throw new RemoteRequestError("missing", "PGRST116");
    },
  };
}

export function createSupabaseTaskRepository(
  local: LocalStorageTaskRepository,
): TaskRepository {
  const client = getSupabaseBrowserClient();
  const auth = createAuth(client);
  const personal = new SupabaseTaskRepository(local, auth, createGateway(client));
  const storage = typeof window === "undefined" ? null : window.localStorage;
  const sharedCache = new LocalStorageTaskRepository(storage, SHARED_TASKS_KEY);
  const shared = new SharedSpaceTaskRepository(sharedCache, createSharedGateway(client));
  return new SupabaseWorkspaceRepository(
    storage,
    personal,
    shared,
    auth,
    createShareGateway(client),
  );
}
