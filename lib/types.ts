export const CYCLE_UNITS = ["day", "week", "month", "year"] as const;

export type CycleUnit = (typeof CYCLE_UNITS)[number];

/** カレンダー日。タイムゾーンずれを避けるため YYYY-MM-DD（ローカル日付）。 */
export type IsoDate = string;

export interface CleaningCycle {
  /** 1以上99以下の整数 */
  interval: number;
  unit: CycleUnit;
}

export interface CleaningTask {
  id: string;
  name: string;
  cycle: CleaningCycle;
  /** null は未実施 */
  lastCleanedOn: IsoDate | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskInput {
  name: string;
  cycle: CleaningCycle;
  lastCleanedOn: IsoDate | null;
}

export type CleanlinessLevel =
  | "never"
  | "fresh"
  | "soon"
  | "due"
  | "dueToday"
  | "overdue";

export interface CleanlinessSnapshot {
  /** 0〜100。期限当日と超過は 0 */
  cleanliness: number;
  elapsedDays: number;
  cycleDays: number | null;
  /** 次回予定日までの日数。超過時は負数 */
  remainingDays: number;
  overdueDays: number;
  nextDueOn: IsoDate | null;
  level: CleanlinessLevel;
}

export interface TaskStoreV1 {
  version: 1;
  tasks: CleaningTask[];
}

export type StorageMode = "persistent" | "memory" | "remote" | "degraded";
