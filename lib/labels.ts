import type {
  CleanlinessLevel,
  CleanlinessSnapshot,
  CleaningCycle,
} from "@/lib/types";

const UNIT_LABEL: Record<CleaningCycle["unit"], string> = {
  day: "日",
  week: "週間",
  month: "ヵ月",
  year: "年",
};

export function cycleLabel(cycle: CleaningCycle): string {
  return `${cycle.interval}${UNIT_LABEL[cycle.unit]}ごと`;
}

export function statusLabel(snapshot: CleanlinessSnapshot): string {
  switch (snapshot.level) {
    case "never":
      return "未実施";
    case "overdue":
      return `${snapshot.overdueDays}日超過`;
    case "dueToday":
      return "今日が期限";
    default:
      return `あと${snapshot.remainingDays}日`;
  }
}

export function gaugeWidth(snapshot: CleanlinessSnapshot): number {
  if (
    snapshot.level === "overdue" ||
    snapshot.level === "never" ||
    snapshot.level === "dueToday"
  ) {
    return 100;
  }
  return snapshot.cleanliness;
}

export function gaugeClass(level: CleanlinessLevel): string {
  switch (level) {
    case "fresh":
      return "bg-emerald-600";
    case "soon":
      return "bg-amber-500";
    case "due":
    case "dueToday":
      return "bg-orange-500";
    case "overdue":
    case "never":
      return "bg-red-600";
  }
}
