"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sortTasks } from "@/lib/sort";
import { STORAGE_KEY } from "@/lib/storage/local-storage-repository";
import { parseImportPayload } from "@/lib/validation";
import type { CleaningTask } from "@/lib/types";
import { GUIDE_SEEN_KEY, GuideDialog } from "@/components/guide-dialog";
import { TaskCard } from "@/components/task-card";
import { useTasks } from "@/components/task-provider";

const MAX_IMPORT_BYTES = 256 * 1024;

function AddTaskLink({
  children,
  className,
}: {
  children: string;
  className: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => router.push(`/tasks/new?n=${crypto.randomUUID()}`)}
    >
      {children}
    </button>
  );
}

function markGuideSeen() {
  try {
    localStorage.setItem(GUIDE_SEEN_KEY, "1");
  } catch {
    // 保存できないブラウザでは、この表示のあいだだけ閉じる。
  }
}

function downloadTasks(tasks: CleaningTask[], today: string) {
  const blob = new Blob([JSON.stringify({ version: 1, tasks }, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `cleaning-pwa-${today}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaskList() {
  const { tasks, today, storageMode, replaceTasks, reloadTasks } = useTasks();
  const ordered = tasks === null || today === null ? null : sortTasks(tasks, today);
  const [guideOpen, setGuideOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<CleaningTask[] | null>(null);
  const [replacing, setReplacing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void reloadTasks();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      void reloadTasks();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [reloadTasks]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        if (localStorage.getItem(GUIDE_SEEN_KEY) !== "1") setGuideOpen(true);
      } catch {
        setGuideOpen(true);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  async function onImportFile(file: File) {
    setImportError(null);
    setPendingImport(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError("読み込めないファイルです");
      return;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text()) as unknown;
    } catch {
      setImportError("読み込めないファイルです");
      return;
    }
    const parsed = parseImportPayload(raw);
    if (!parsed.ok) {
      setImportError(parsed.message);
      return;
    }
    setPendingImport(parsed.tasks);
  }

  async function confirmImport() {
    if (!pendingImport || replacing) return;
    setReplacing(true);
    try {
      await replaceTasks(pendingImport);
      setPendingImport(null);
      setImportError(null);
    } catch {
      // 保存失敗は上部のエラー表示に出す。選んだ内容は残して再試行できる。
    } finally {
      setReplacing(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-10 flex flex-col gap-3 border-b border-slate-200 bg-[#eef3f1]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">掃除</h1>
            <p className="text-xs text-slate-600">汚れている順</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="使い方を見る"
              className="pressable pressable-raise inline-flex size-11 items-center justify-center rounded-full bg-white text-base font-semibold text-teal-800 ring-1 ring-slate-300"
              onClick={() => setGuideOpen(true)}
            >
              ?
            </button>
            <AddTaskLink className="pressable pressable-solid inline-flex min-h-11 items-center rounded-full bg-teal-800 px-4 text-sm font-semibold text-white">
              追加
            </AddTaskLink>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={ordered === null || today === null}
            className="pressable pressable-raise min-h-11 rounded-full bg-white px-4 text-sm font-medium text-slate-800 ring-1 ring-slate-300 disabled:opacity-60"
            onClick={() => {
              if (!tasks || !today) return;
              downloadTasks(tasks, today);
            }}
          >
            書き出す
          </button>
          <button
            type="button"
            className="pressable pressable-raise min-h-11 rounded-full bg-white px-4 text-sm font-medium text-slate-800 ring-1 ring-slate-300"
            onClick={() => fileRef.current?.click()}
          >
            読み込む
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void onImportFile(file);
            }}
          />
        </div>
      </header>
      {importError ? (
        <p className="px-4 pt-3 text-sm text-red-800" role="alert">
          {importError}
        </p>
      ) : null}
      {pendingImport ? (
        <div className="mx-4 mt-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-sm text-slate-800">
            {pendingImport.length}件に入れ替えます。今あるタスクは、この内容に置き換わります。
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={replacing}
              className="pressable pressable-solid min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white disabled:opacity-60"
              onClick={() => void confirmImport()}
            >
              入れ替える
            </button>
            <button
              type="button"
              disabled={replacing}
              className="pressable min-h-11 rounded-xl px-4 text-sm font-medium text-slate-700"
              onClick={() => setPendingImport(null)}
            >
              やめる
            </button>
          </div>
        </div>
      ) : null}
      <GuideDialog
        open={guideOpen}
        storageMode={storageMode}
        onClose={() => {
          markGuideSeen();
          setGuideOpen(false);
        }}
      />
      <main className="grid flex-1 grid-cols-1 content-start gap-3 px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:gap-4 lg:px-6">
        {ordered === null ? (
          <p className="text-sm text-slate-600 md:col-span-2">読み込み中</p>
        ) : ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center md:col-span-2">
            <p className="text-base font-medium text-slate-800">タスクはまだありません</p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              名前と周期を登録すると、前回の掃除日からの清潔度を一覧で見られます。
            </p>
            <AddTaskLink className="pressable pressable-solid mt-5 inline-flex min-h-11 items-center rounded-full bg-teal-800 px-5 text-sm font-semibold text-white">
              最初のタスクを追加
            </AddTaskLink>
          </div>
        ) : today ? (
          ordered.map((task, index) => (
            <TaskCard key={task.id} task={task} today={today} enterIndex={index} />
          ))
        ) : null}
      </main>
    </>
  );
}
