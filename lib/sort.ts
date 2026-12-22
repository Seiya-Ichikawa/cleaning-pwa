import { evaluateTask } from "@/lib/cleanliness";
import type { CleanlinessSnapshot, CleaningTask, IsoDate } from "@/lib/types";

interface RankedTask {
  task: CleaningTask;
  snapshot: CleanlinessSnapshot;
}

function compareRanked(a: RankedTask, b: RankedTask): number {
  const aNever = a.snapshot.level === "never" ? 0 : 1;
  const bNever = b.snapshot.level === "never" ? 0 : 1;
  if (aNever !== bNever) return aNever - bNever;
  if (a.snapshot.cleanliness !== b.snapshot.cleanliness) {
    return a.snapshot.cleanliness - b.snapshot.cleanliness;
  }
  if (a.snapshot.overdueDays !== b.snapshot.overdueDays) {
    return b.snapshot.overdueDays - a.snapshot.overdueDays;
  }
  if (a.snapshot.remainingDays !== b.snapshot.remainingDays) {
    return a.snapshot.remainingDays - b.snapshot.remainingDays;
  }
  return a.task.name.localeCompare(b.task.name, "ja");
}

export function sortTasks(
  tasks: readonly CleaningTask[],
  today: IsoDate,
): CleaningTask[] {
  return tasks
    .map((task) => ({ task, snapshot: evaluateTask(task, today) }))
    .sort(compareRanked)
    .map((item) => item.task);
}

export function orderTasksByIds(
  tasks: readonly CleaningTask[],
  ids: readonly string[],
): CleaningTask[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const ordered: CleaningTask[] = [];
  const seen = new Set<string>();

  for (const id of ids) {
    const task = byId.get(id);
    if (!task || seen.has(id)) continue;
    ordered.push(task);
    seen.add(id);
  }

  for (const task of tasks) {
    if (seen.has(task.id)) continue;
    ordered.push(task);
    seen.add(task.id);
  }

  return ordered;
}
