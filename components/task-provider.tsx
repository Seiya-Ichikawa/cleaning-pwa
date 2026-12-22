"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { todayIso } from "@/lib/dates";
import { createTaskRepository } from "@/lib/storage";
import type { TaskRepository } from "@/lib/storage/repository";
import type { ShareSession, ViewMode } from "@/lib/storage/share-session";
import {
  isWorkspaceRepository,
  type WorkspaceRepository,
} from "@/lib/storage/workspace-repository";
import type { CleaningTask, IsoDate, StorageMode, TaskInput } from "@/lib/types";

interface UndoState {
  taskId: string;
  previous: IsoDate | null;
}

interface TaskContextValue {
  tasks: CleaningTask[] | null;
  today: IsoDate | null;
  storageMode: StorageMode;
  error: string | null;
  undo: UndoState | null;
  shareEnabled: boolean;
  viewMode: ViewMode;
  shareSession: ShareSession | null;
  createTask: (input: TaskInput) => Promise<void>;
  updateTask: (id: string, input: TaskInput) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  completeTask: (id: string) => Promise<void>;
  undoComplete: () => Promise<void>;
  reloadTasks: () => Promise<void>;
  createShare: (copyPersonal: boolean) => Promise<void>;
  joinShare: (rawCode: string) => Promise<void>;
  rotateShareCode: () => Promise<void>;
  leaveShare: () => Promise<void>;
  showPersonal: () => Promise<void>;
  showShared: () => Promise<void>;
}

const TaskContext = createContext<TaskContextValue | null>(null);

function workspaceOf(repository: TaskRepository | null): WorkspaceRepository | null {
  if (!repository || !isWorkspaceRepository(repository)) return null;
  return repository;
}

export function TaskProvider({ children }: { children: React.ReactNode }) {
  const repositoryRef = useRef<TaskRepository | null>(null);
  const undoTimer = useRef<number | null>(null);
  const inFlight = useRef(false);
  const readyRef = useRef(false);
  const [tasks, setTasks] = useState<CleaningTask[] | null>(null);
  const [today, setToday] = useState<IsoDate | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode>("persistent");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("personal");
  const [shareSession, setShareSession] = useState<ShareSession | null>(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimer.current !== null) {
      window.clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
  }, []);

  const syncShareState = useCallback((repository: TaskRepository) => {
    const workspace = workspaceOf(repository);
    setShareEnabled(Boolean(workspace?.shareEnabled()));
    setViewMode(workspace?.viewMode() ?? "personal");
    setShareSession(workspace?.shareSession() ?? null);
  }, []);

  const applySnapshot = useCallback(
    async (repository: TaskRepository) => {
      setTasks(await repository.list());
      setStorageMode(repository.storageMode());
      syncShareState(repository);
    },
    [syncShareState],
  );

  useEffect(() => {
    const shared = shareEnabled && viewMode === "shared";
    document.documentElement.style.setProperty(
      "--background",
      shared ? "#e4eef6" : "#eef3f1",
    );
    document.body.classList.toggle("is-shared-view", shared);
    return () => {
      document.documentElement.style.setProperty("--background", "#eef3f1");
      document.body.classList.remove("is-shared-view");
    };
  }, [shareEnabled, viewMode]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const repository = await createTaskRepository();
        if (!active) return;
        repositoryRef.current = repository;
        const workspace = workspaceOf(repository);
        if (workspace) await workspace.refreshShareState();
        const items = await repository.list();
        if (!active) return;
        setToday(todayIso());
        setTasks(items);
        setStorageMode(repository.storageMode());
        syncShareState(repository);
        readyRef.current = true;
      } catch {
        if (!active) return;
        const fallback = repositoryRef.current;
        setToday(todayIso());
        if (fallback) {
          setTasks(await fallback.list().catch(() => []));
          setStorageMode(fallback.storageMode());
          syncShareState(fallback);
        } else {
          setTasks([]);
        }
        setError("保存データを読み込めませんでした");
        readyRef.current = true;
      }
    })();
    return () => {
      active = false;
      clearUndoTimer();
    };
  }, [clearUndoTimer, syncShareState]);

  const reloadTasks = useCallback(async () => {
    const repository = repositoryRef.current;
    if (!repository || !readyRef.current || inFlight.current) return;
    try {
      const workspace = workspaceOf(repository);
      if (workspace) await workspace.refreshShareState();
      const items = await repository.reload();
      if (inFlight.current) return;
      setTasks(items);
      setStorageMode(repository.storageMode());
      syncShareState(repository);
    } catch {
      // 読み直しに失敗したときは、いま表示している内容を残す。
    }
  }, [syncShareState]);

  const armUndo = useCallback(
    (next: UndoState) => {
      clearUndoTimer();
      setUndo(next);
      undoTimer.current = window.setTimeout(() => setUndo(null), 5000);
    },
    [clearUndoTimer],
  );

  const run = useCallback(
    async (action: (repository: TaskRepository) => Promise<void>) => {
      const repository = repositoryRef.current;
      if (!repository) throw new Error("保存の準備ができていません");
      if (inFlight.current) throw new Error("処理中です");
      inFlight.current = true;
      try {
        await action(repository);
        setError(null);
        setStorageMode(repository.storageMode());
        syncShareState(repository);
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "保存できませんでした";
        if (message !== "処理中です") setError(message);
        throw caught;
      } finally {
        inFlight.current = false;
      }
    },
    [syncShareState],
  );

  const requireWorkspace = useCallback((repository: TaskRepository) => {
    const workspace = workspaceOf(repository);
    if (!workspace) throw new Error("共有はクラウド接続時だけ使えます");
    return workspace;
  }, []);

  const value = useMemo<TaskContextValue>(
    () => ({
      tasks,
      today,
      storageMode,
      error,
      undo,
      shareEnabled,
      viewMode,
      shareSession,
      createTask: (input) =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await repository.create(input);
          await applySnapshot(repository);
        }),
      updateTask: (id, input) =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await repository.update(id, input);
          await applySnapshot(repository);
        }),
      deleteTask: (id) =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await repository.delete(id);
          await applySnapshot(repository);
        }),
      completeTask: (id) =>
        run(async (repository) => {
          const current = tasks?.find((task) => task.id === id);
          if (!current) throw new Error("タスクが見つかりません");
          await repository.complete(id, today ?? todayIso());
          await applySnapshot(repository);
          armUndo({ taskId: id, previous: current.lastCleanedOn });
        }),
      undoComplete: () =>
        run(async (repository) => {
          if (!undo) return;
          clearUndoTimer();
          const current = tasks?.find((task) => task.id === undo.taskId);
          if (!current) {
            setUndo(null);
            return;
          }
          await repository.update(current.id, {
            name: current.name,
            cycle: current.cycle,
            lastCleanedOn: undo.previous,
          });
          setUndo(null);
          await applySnapshot(repository);
        }),
      reloadTasks,
      createShare: (copyPersonal) =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await requireWorkspace(repository).createShare(copyPersonal);
          await applySnapshot(repository);
        }),
      joinShare: (rawCode) =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await requireWorkspace(repository).joinShare(rawCode);
          await applySnapshot(repository);
        }),
      rotateShareCode: () =>
        run(async (repository) => {
          await requireWorkspace(repository).rotateShareCode();
          syncShareState(repository);
        }),
      leaveShare: () =>
        run(async (repository) => {
          clearUndoTimer();
          setUndo(null);
          await requireWorkspace(repository).leaveShare();
          await applySnapshot(repository);
        }),
      showPersonal: () =>
        run(async (repository) => {
          await requireWorkspace(repository).showPersonal();
          await applySnapshot(repository);
        }),
      showShared: () =>
        run(async (repository) => {
          await requireWorkspace(repository).showShared();
          await applySnapshot(repository);
        }),
    }),
    [
      applySnapshot,
      armUndo,
      clearUndoTimer,
      error,
      reloadTasks,
      requireWorkspace,
      run,
      shareEnabled,
      shareSession,
      storageMode,
      syncShareState,
      tasks,
      today,
      undo,
      viewMode,
    ],
  );

  return (
    <TaskContext.Provider value={value}>
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col">
        {tasks !== null && storageMode === "memory" ? (
          <p className="bg-amber-100 px-4 py-2 text-sm text-amber-950" role="status">
            このブラウザには保存できていません。表示中のデータは再読み込みで消えることがあります。
          </p>
        ) : null}
        {tasks !== null && storageMode === "degraded" ? (
          <p className="bg-amber-100 px-4 py-2 text-sm text-amber-950" role="status">
            クラウドに接続できないため、この端末の内容を表示しています。接続が戻るまで変更は保存されません。
          </p>
        ) : null}
        {error ? (
          <p className="bg-red-100 px-4 py-2 text-sm text-red-900" role="alert">
            {error}
          </p>
        ) : null}
        {children}
        {undo ? (
          <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="undo-toast mx-auto flex max-w-lg items-center justify-between gap-3 rounded-2xl bg-slate-800 px-4 py-3 text-white">
              <p className="text-sm">掃除完了を記録しました</p>
              <button
                type="button"
                className="pressable pressable-ghost min-h-11 px-3 text-sm font-semibold"
                onClick={() => {
                  void value.undoComplete().catch(() => undefined);
                }}
              >
                取り消す
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </TaskContext.Provider>
  );
}

export function useTasks(): TaskContextValue {
  const value = useContext(TaskContext);
  if (!value) throw new Error("TaskProvider の内側で使ってください");
  return value;
}
