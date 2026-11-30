"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { evaluateTask } from "@/lib/cleanliness";
import { formatDisplayDate } from "@/lib/dates";
import { cycleLabel, statusLabel } from "@/lib/labels";
import type { CleaningTask, IsoDate } from "@/lib/types";
import { CleanlinessGauge } from "@/components/cleanliness-gauge";
import { useTasks } from "@/components/task-provider";

export function TaskCard({
  task,
  today,
  enterIndex = 0,
}: {
  task: CleaningTask;
  today: IsoDate;
  enterIndex?: number;
}) {
  const { completeTask } = useTasks();
  const snapshot = evaluateTask(task, today);
  const next = snapshot.nextDueOn ? formatDisplayDate(snapshot.nextDueOn) : "未定";
  const [seenUpdatedAt, setSeenUpdatedAt] = useState(task.updatedAt);
  const [armedAt, setArmedAt] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const celebrating = burst > 0;

  if (task.updatedAt !== seenUpdatedAt) {
    setSeenUpdatedAt(task.updatedAt);
    if (armedAt !== null && armedAt === seenUpdatedAt) {
      setArmedAt(null);
      setBurst((current) => current + 1);
    } else {
      setArmedAt(null);
      if (burst !== 0) setBurst(0);
    }
  }

  useEffect(() => {
    if (burst === 0) return;
    const timer = window.setTimeout(() => setBurst(0), 760);
    return () => window.clearTimeout(timer);
  }, [burst]);

  const enterStyle: CSSProperties | undefined =
    enterIndex > 0 ? { animationDelay: `${Math.min(enterIndex, 6) * 35}ms` } : undefined;

  return (
    <article
      className={`task-card relative min-w-0 rounded-2xl border border-slate-200 bg-white p-4 ${
        celebrating ? "is-celebrating" : ""
      }`}
      style={enterStyle}
    >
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
          <CleanlinessGauge snapshot={snapshot} burst={burst} />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-800">{statusLabel(snapshot)}</p>
          <p className="shrink-0 text-sm font-medium text-slate-700">次回 {next}</p>
        </div>
      </Link>
      <button
        type="button"
        className={`pressable pressable-solid mt-4 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white ${
          celebrating ? `is-success ${burst % 2 === 1 ? "pop-a" : "pop-b"}` : ""
        }`}
        onClick={() => {
          setArmedAt(task.updatedAt);
          void completeTask(task.id).then(
            () => undefined,
            () => setArmedAt(null),
          );
        }}
      >
        {celebrating ? "記録しました" : "掃除完了"}
      </button>
      {celebrating ? <span key={burst} className="complete-spark" aria-hidden="true" /> : null}
    </article>
  );
}
