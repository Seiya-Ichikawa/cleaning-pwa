import { describe, expect, it } from "vitest";
import { cycleLabel, gaugeClass, gaugeWidth, statusLabel } from "@/lib/labels";
import type { CleanlinessLevel, CleanlinessSnapshot } from "@/lib/types";

function snapshot(
  partial: Partial<CleanlinessSnapshot> & Pick<CleanlinessSnapshot, "level">,
): CleanlinessSnapshot {
  return {
    cleanliness: 0,
    elapsedDays: 0,
    cycleDays: 7,
    remainingDays: 0,
    overdueDays: 0,
    nextDueOn: "2026-11-27",
    ...partial,
  };
}

describe("cycleLabel", () => {
  it("formats each cycle unit", () => {
    expect(cycleLabel({ interval: 3, unit: "day" })).toBe("3日ごと");
    expect(cycleLabel({ interval: 2, unit: "week" })).toBe("2週間ごと");
    expect(cycleLabel({ interval: 1, unit: "month" })).toBe("1ヵ月ごと");
    expect(cycleLabel({ interval: 1, unit: "year" })).toBe("1年ごと");
  });
});

describe("statusLabel", () => {
  it("names never, overdue, due today, and remaining days", () => {
    expect(statusLabel(snapshot({ level: "never" }))).toBe("未実施");
    expect(statusLabel(snapshot({ level: "overdue", overdueDays: 6 }))).toBe("6日超過");
    expect(statusLabel(snapshot({ level: "dueToday" }))).toBe("今日が期限");
    expect(statusLabel(snapshot({ level: "fresh", remainingDays: 82 }))).toBe("あと82日");
  });
});

describe("gaugeWidth", () => {
  it("fills the bar for never, overdue, and due today", () => {
    for (const level of ["never", "overdue", "dueToday"] as const) {
      expect(gaugeWidth(snapshot({ level, cleanliness: 0 }))).toBe(100);
    }
  });

  it("uses the cleanliness percent while the task is still inside the cycle", () => {
    expect(gaugeWidth(snapshot({ level: "soon", cleanliness: 40 }))).toBe(40);
  });
});

describe("gaugeClass", () => {
  it("maps each cleanliness level to its bar color", () => {
    const classes: Record<CleanlinessLevel, string> = {
      fresh: "bg-emerald-600",
      soon: "bg-amber-700",
      due: "bg-rose-600",
      dueToday: "bg-rose-600",
      overdue: "bg-red-700",
      never: "bg-red-700",
    };
    for (const level of Object.keys(classes) as CleanlinessLevel[]) {
      expect(gaugeClass(level)).toBe(classes[level]);
    }
  });
});
