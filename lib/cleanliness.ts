import { addCycle, diffDays } from "@/lib/dates";
import type { CleanlinessSnapshot, CleaningTask, IsoDate } from "@/lib/types";

export const FRESH_AT = 67;
export const SOON_AT = 34;

export function evaluateTask(
  task: CleaningTask,
  today: IsoDate,
): CleanlinessSnapshot {
  if (task.lastCleanedOn === null) {
    return {
      cleanliness: 0,
      elapsedDays: 0,
      cycleDays: null,
      remainingDays: 0,
      overdueDays: 0,
      nextDueOn: null,
      level: "never",
    };
  }

  const nextDueOn = addCycle(task.lastCleanedOn, task.cycle);
  const cycleDays = Math.max(1, diffDays(task.lastCleanedOn, nextDueOn));
  const elapsedDays = Math.max(0, diffDays(task.lastCleanedOn, today));
  const remainingDays = cycleDays - elapsedDays;
  const overdueDays = Math.max(0, -remainingDays);

  let cleanliness = Math.round((1 - elapsedDays / cycleDays) * 100);
  cleanliness = Math.min(100, Math.max(0, cleanliness));

  if (today > nextDueOn) {
    return {
      cleanliness: 0,
      elapsedDays,
      cycleDays,
      remainingDays,
      overdueDays,
      nextDueOn,
      level: "overdue",
    };
  }

  if (today === nextDueOn) {
    return {
      cleanliness: 0,
      elapsedDays,
      cycleDays,
      remainingDays,
      overdueDays: 0,
      nextDueOn,
      level: "dueToday",
    };
  }

  let level: CleanlinessSnapshot["level"];
  if (cleanliness >= FRESH_AT) level = "fresh";
  else if (cleanliness >= SOON_AT) level = "soon";
  else level = "due";

  return {
    cleanliness,
    elapsedDays,
    cycleDays,
    remainingDays,
    overdueDays: 0,
    nextDueOn,
    level,
  };
}
