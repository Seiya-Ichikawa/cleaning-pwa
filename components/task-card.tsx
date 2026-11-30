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
  const next = snapshot.nextDueOn ? formatDisplayDate(snapshot.nextDueOn) : "未定";

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4">
      <Link href={`/tasks/${task.id}`} className="block min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-semibold leading-snug text-slate-900">
            {task.name}
          </h2>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
            {snapshot.cleanliness}%
          </p>
        </div>
        <p className="mt-1 text-sm text-slate-500">{cycleLabel(task.cycle)}</p>
        <div className="mt-3">
          <CleanlinessGauge snapshot={snapshot} />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-800">{statusLabel(snapshot)}</p>
          <p className="shrink-0 text-sm font-medium text-slate-700">次回 {next}</p>
        </div>
      </Link>
      <button
        type="button"
        className="mt-4 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
        onClick={() => void completeTask(task.id)}
      >
        掃除完了
      </button>
    </article>
  );
}
