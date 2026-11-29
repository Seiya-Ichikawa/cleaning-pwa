"use client";

import Link from "next/link";
import { evaluateTask } from "@/lib/cleanliness";
import { formatDisplayDate } from "@/lib/dates";
import { cycleLabel, statusLabel } from "@/lib/labels";
import type { CleaningTask, IsoDate } from "@/lib/types";
import { CleanlinessGauge } from "@/components/cleanliness-gauge";
import { useTasks } from "@/components/task-provider";

export function TaskCard({ task, today }: { task: CleaningTask; today: IsoDate }) {
  const { completeTask } = useTasks();
  const snapshot = evaluateTask(task, today);
  const previous = task.lastCleanedOn
    ? formatDisplayDate(task.lastCleanedOn)
    : "未実施";
  const next = snapshot.nextDueOn ? formatDisplayDate(snapshot.nextDueOn) : "未定";

  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-4">
      <Link href={`/tasks/${task.id}`} className="block">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-stone-900">{task.name}</h2>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-stone-700">
            {snapshot.cleanliness}%
          </p>
        </div>
        <p className="mt-1 text-sm text-stone-500">{cycleLabel(task.cycle)}</p>
        <div className="mt-3">
          <CleanlinessGauge snapshot={snapshot} />
        </div>
        <p className="mt-2 text-sm font-medium text-stone-800">{statusLabel(snapshot)}</p>
        <p className="mt-1 text-xs text-stone-500">
          前回 {previous} · 次回 {next}
        </p>
      </Link>
      <button
        type="button"
        className="mt-4 min-h-11 w-full rounded-xl bg-stone-900 text-sm font-semibold text-white"
        onClick={() => void completeTask(task.id)}
      >
        掃除完了
      </button>
    </article>
  );
}
