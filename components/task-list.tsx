"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sortTasks } from "@/lib/sort";
import { STORAGE_KEY } from "@/lib/storage/local-storage-repository";
import { GUIDE_SEEN_KEY, GuideDialog } from "@/components/guide-dialog";
import { TaskCard } from "@/components/task-card";
import { useTasks } from "@/components/task-provider";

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

export function TaskList() {
  const { tasks, today, storageMode, reloadTasks } = useTasks();
  const ordered = tasks === null || today === null ? null : sortTasks(tasks, today);
  const [guideOpen, setGuideOpen] = useState(false);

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

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-[#eef3f1]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-6">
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
      </header>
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
