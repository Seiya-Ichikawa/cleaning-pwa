import { isIsoDate } from "@/lib/dates";
import {
  CYCLE_UNITS,
  type CleaningTask,
  type CycleUnit,
  type IsoDate,
  type TaskInput,
} from "@/lib/types";

export const MAX_TASKS = 50;
export const TASK_LIMIT_MESSAGE = "タスクは50件までです";

const UNSAFE_CHARS =
  /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface FieldError {
  field: "name" | "interval" | "unit" | "lastCleanedOn";
  message: string;
}

export interface TaskFormValues {
  name: string;
  interval: string;
  unit: string;
  lastCleanedOn: string | null;
}

/** プレーンテキストへ正規化する。HTML としては解釈しない。 */
export function normalizeTaskName(raw: string): string {
  return raw.normalize("NFKC").replace(UNSAFE_CHARS, "").trim();
}

function isCycleUnit(value: string): value is CycleUnit {
  return (CYCLE_UNITS as readonly string[]).includes(value);
}

export function parseTaskInput(
  raw: TaskFormValues,
  today: IsoDate,
): { ok: true; value: TaskInput } | { ok: false; errors: FieldError[] } {
  const errors: FieldError[] = [];
  const name = normalizeTaskName(raw.name);
  if (name.length < 1 || name.length > 40) {
    errors.push({
      field: "name",
      message: "タスク名は1〜40文字にしてください",
    });
  }

  const interval = Number(raw.interval.normalize("NFKC"));
  if (!Number.isInteger(interval) || interval < 1 || interval > 99) {
    errors.push({
      field: "interval",
      message: "周期は1〜99の整数にしてください",
    });
  }

  if (!isCycleUnit(raw.unit)) {
    errors.push({ field: "unit", message: "周期の単位を選んでください" });
  }

  let lastCleanedOn: IsoDate | null = null;
  if (raw.lastCleanedOn !== null) {
    if (!isIsoDate(raw.lastCleanedOn)) {
      errors.push({
        field: "lastCleanedOn",
        message: "前回の掃除日が正しくありません",
      });
    } else if (raw.lastCleanedOn > today) {
      errors.push({
        field: "lastCleanedOn",
        message: "前回の掃除日は今日以前にしてください",
      });
    } else {
      lastCleanedOn = raw.lastCleanedOn;
    }
  }

  if (errors.length > 0 || !isCycleUnit(raw.unit) || !Number.isInteger(interval)) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      name,
      cycle: { interval, unit: raw.unit },
      lastCleanedOn,
    },
  };
}

export function assertTaskInput(input: TaskInput, today: IsoDate): TaskInput {
  const parsed = parseTaskInput(
    {
      name: input.name,
      interval: String(input.cycle.interval),
      unit: input.cycle.unit,
      lastCleanedOn: input.lastCleanedOn,
    },
    today,
  );
  if (!parsed.ok) {
    throw new Error(parsed.errors[0]?.message ?? "入力が不正です");
  }
  return parsed.value;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function parseStoredTask(value: unknown): CleaningTask | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || !UUID.test(record.id)) return null;
  if (typeof record.name !== "string") return null;
  const name = normalizeTaskName(record.name);
  if (name.length < 1 || name.length > 40) return null;
  if (!record.cycle || typeof record.cycle !== "object") return null;
  const cycle = record.cycle as Record<string, unknown>;
  if (
    typeof cycle.interval !== "number" ||
    !Number.isInteger(cycle.interval) ||
    cycle.interval < 1 ||
    cycle.interval > 99
  ) {
    return null;
  }
  if (typeof cycle.unit !== "string" || !isCycleUnit(cycle.unit)) return null;
  let lastCleanedOn: IsoDate | null;
  if (record.lastCleanedOn === null) lastCleanedOn = null;
  else if (typeof record.lastCleanedOn === "string" && isIsoDate(record.lastCleanedOn)) {
    lastCleanedOn = record.lastCleanedOn;
  } else return null;
  if (!isTimestamp(record.createdAt) || !isTimestamp(record.updatedAt)) return null;

  return {
    id: record.id,
    name,
    cycle: { interval: cycle.interval, unit: cycle.unit },
    lastCleanedOn,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export const IMPORT_INVALID_MESSAGE = "読み込めないファイルです";

/** 書き出しファイルは全件入れ替えにだけ使う。一部でも壊れていたら拒否する。 */
export function parseImportPayload(
  raw: unknown,
): { ok: true; tasks: CleaningTask[] } | { ok: false; message: string } {
  const parsed = parseTaskStore(raw);
  if (!parsed.ok || parsed.dropped > 0) {
    return { ok: false, message: IMPORT_INVALID_MESSAGE };
  }
  if (parsed.tasks.length > MAX_TASKS) {
    return { ok: false, message: TASK_LIMIT_MESSAGE };
  }
  return { ok: true, tasks: parsed.tasks };
}

export function parseTaskStore(
  raw: unknown,
): { ok: true; tasks: CleaningTask[]; dropped: number } | { ok: false } {
  if (!raw || typeof raw !== "object") return { ok: false };
  const record = raw as Record<string, unknown>;
  if (record.version !== 1 || !Array.isArray(record.tasks)) return { ok: false };

  const tasks: CleaningTask[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  for (const item of record.tasks) {
    const task = parseStoredTask(item);
    if (!task || seen.has(task.id)) {
      dropped += 1;
      continue;
    }
    seen.add(task.id);
    tasks.push(task);
  }
  return { ok: true, tasks, dropped };
}
