"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CleaningTask, CycleUnit, IsoDate } from "@/lib/types";
import type { ViewMode } from "@/lib/storage/share-session";
import { parseTaskInput } from "@/lib/validation";
import { useTasks } from "@/components/task-provider";

const UNIT_OPTIONS: { unit: CycleUnit; label: string }[] = [
  { unit: "day", label: "日" },
  { unit: "week", label: "週" },
  { unit: "month", label: "ヵ月" },
  { unit: "year", label: "年" },
];

export function TaskForm({
  mode,
  task,
}: {
  mode: "create" | "edit";
  task?: CleaningTask;
}) {
  const { today, shareEnabled, viewMode } = useTasks();
  if (!today) {
    return <p className="px-4 py-8 text-sm text-slate-600">読み込み中</p>;
  }
  return (
    <TaskFormFields
      mode={mode}
      task={task}
      today={today}
      shareEnabled={shareEnabled}
      viewMode={viewMode}
    />
  );
}

function TaskFormFields({
  mode,
  task,
  today,
  shareEnabled,
  viewMode,
}: {
  mode: "create" | "edit";
  task?: CleaningTask;
  today: IsoDate;
  shareEnabled: boolean;
  viewMode: ViewMode;
}) {
  const router = useRouter();
  const { createTask, updateTask, deleteTask } = useTasks();
  const viewingShared = shareEnabled && viewMode === "shared";
  const [name, setName] = useState(task?.name ?? "");
  const [intervalText, setIntervalText] = useState(
    task ? String(task.cycle.interval) : "1",
  );
  const [unit, setUnit] = useState<CycleUnit>(task?.cycle.unit ?? "week");
  const [neverCleaned, setNeverCleaned] = useState(task ? task.lastCleanedOn === null : false);
  const [lastCleanedOn, setLastCleanedOn] = useState(task?.lastCleanedOn ?? today);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const cooldownUntil = useRef(0);

  function blocked(): boolean {
    return pendingRef.current || Date.now() < cooldownUntil.current;
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked()) return;
    const parsed = parseTaskInput(
      {
        name,
        interval: intervalText,
        unit,
        lastCleanedOn: neverCleaned ? null : lastCleanedOn,
      },
      today,
    );
    if (!parsed.ok) {
      setErrors(parsed.errors.map((error) => error.message));
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setErrors([]);
    try {
      if (mode === "create") await createTask(parsed.value);
      else if (task) await updateTask(task.id, parsed.value);
      cooldownUntil.current = Date.now() + 1000;
      flushSync(() => {
        if (mode === "create") {
          setName("");
          setIntervalText("1");
          setUnit("week");
          setNeverCleaned(false);
          setLastCleanedOn(today);
          setErrors([]);
        }
      });
      router.push("/");
    } catch {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function onDelete() {
    if (!task || blocked()) return;
    pendingRef.current = true;
    setPending(true);
    try {
      await deleteTask(task.id);
      cooldownUntil.current = Date.now() + 1000;
      router.push("/");
    } catch {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
      <header
        className={`sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] ${
          viewingShared
            ? "border-sky-200 bg-[#e4eef6]/95"
            : "border-slate-200 bg-[#eef3f1]/95"
        }`}
      >
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            {mode === "create" ? "タスクを追加" : "タスクを編集"}
          </h1>
          {shareEnabled ? (
            <p className="text-xs font-medium text-slate-600">
              {viewMode === "shared" ? "共有中" : "個人用"}
            </p>
          ) : null}
        </div>
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800">
          一覧へ
        </Link>
      </header>
      <form
        data-tutorial={mode === "create" ? "form" : undefined}
        className="flex flex-1 flex-col gap-5 px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => void onSubmit(event)}
      >
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-800">
          タスク名
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            required
            autoComplete="off"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900"
          />
        </label>
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-medium text-slate-800">周期</legend>
          <div className="flex min-w-0 items-center gap-2">
            <input
              value={intervalText}
              onChange={(event) => setIntervalText(event.target.value)}
              inputMode="numeric"
              aria-label="周期の数"
              className="min-h-11 w-20 shrink-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900"
            />
            <div className="grid min-w-0 flex-1 grid-cols-4 gap-1">
              {UNIT_OPTIONS.map((option) => (
                <button
                  key={option.unit}
                  type="button"
                  aria-pressed={unit === option.unit}
                  onClick={() => setUnit(option.unit)}
                  className={`pressable min-h-11 rounded-xl text-sm font-medium ${
                    unit === option.unit
                      ? "pressable-solid bg-teal-800 text-white"
                      : "pressable-raise bg-white text-slate-700 ring-1 ring-slate-300"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={neverCleaned}
            onChange={(event) => setNeverCleaned(event.target.checked)}
            className="size-5 accent-teal-800"
          />
          まだ掃除していない
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium text-slate-800">
          前回の掃除日
          <input
            type="date"
            value={lastCleanedOn}
            max={today}
            disabled={neverCleaned}
            onChange={(event) => setLastCleanedOn(event.target.value)}
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900 disabled:bg-slate-100"
          />
        </label>
        {errors.length > 0 ? (
          <ul className="list-disc pl-5 text-sm text-red-800" role="alert">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}
        <button
          type="submit"
          data-tutorial={mode === "create" ? "save" : undefined}
          disabled={pending}
          className="pressable pressable-solid min-h-11 rounded-xl bg-teal-800 text-sm font-semibold text-white disabled:opacity-60"
        >
          保存
        </button>
        {mode === "edit" && task ? (
          confirmDelete ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => void onDelete()}
              className="pressable pressable-danger min-h-11 rounded-xl bg-red-700 text-sm font-semibold text-white"
            >
              削除する
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="pressable min-h-11 rounded-xl text-sm font-semibold text-red-700"
            >
              削除
            </button>
          )
        ) : null}
      </form>
    </div>
  );
}

export function EditTask({ id }: { id: string }) {
  const { tasks } = useTasks();
  if (tasks === null) {
    return <p className="px-4 py-8 text-sm text-slate-600">読み込み中</p>;
  }
  const task = tasks.find((item) => item.id === id);
  if (!task) {
    return (
      <div className="px-4 py-8">
        <p className="text-sm text-slate-700">タスクが見つかりません</p>
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-teal-800">
          一覧へ
        </Link>
      </div>
    );
  }
  return <TaskForm key={task.updatedAt} mode="edit" task={task} />;
}
