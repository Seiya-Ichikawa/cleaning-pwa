"use client";

import { useRouter } from "next/navigation";
import { sortTasks } from "@/lib/sort";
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

export function TaskList() {
  const { tasks, today } = useTasks();
  const ordered = tasks === null || today === null ? null : sortTasks(tasks, today);

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-[#eef3f1]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">掃除</h1>
          <p className="text-xs text-slate-500">汚れている順</p>
        </div>
        <AddTaskLink className="inline-flex min-h-11 items-center rounded-full bg-teal-800 px-4 text-sm font-semibold text-white">
          追加
        </AddTaskLink>
      </header>
      <main className="grid flex-1 grid-cols-1 content-start gap-3 px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:gap-4 lg:px-6">
        {ordered === null ? (
          <p className="text-sm text-slate-500 md:col-span-2">読み込み中</p>
        ) : ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center md:col-span-2">
            <p className="text-base font-medium text-slate-800">タスクはまだありません</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              名前と周期を登録すると、前回の掃除日からの清潔度を一覧で見られます。
            </p>
            <AddTaskLink className="mt-5 inline-flex min-h-11 items-center rounded-full bg-teal-800 px-5 text-sm font-semibold text-white">
              最初のタスクを追加
            </AddTaskLink>
          </div>
        ) : today ? (
          ordered.map((task) => <TaskCard key={task.id} task={task} today={today} />)
        ) : null}
      </main>
    </>
  );
}
