import { describe, expect, it } from "vitest";
import { evaluateTask } from "@/lib/cleanliness";
import { orderTasksByIds, sortTasks } from "@/lib/sort";
import type { CleaningTask } from "@/lib/types";

const TODAY = "2026-11-27";

function task(
  partial: Pick<CleaningTask, "name" | "cycle" | "lastCleanedOn"> & { id?: string },
): CleaningTask {
  return {
    id: partial.id ?? crypto.randomUUID(),
    name: partial.name,
    cycle: partial.cycle,
    lastCleanedOn: partial.lastCleanedOn,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
}

describe("evaluateTask", () => {
  it("marks a 2-week task cleaned on Nov 7 as 6 days overdue", () => {
    const snapshot = evaluateTask(
      task({
        name: "排水口",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: "2026-11-07",
      }),
      TODAY,
    );
    expect(snapshot.cleanliness).toBe(0);
    expect(snapshot.overdueDays).toBe(6);
    expect(snapshot.level).toBe("overdue");
  });

  it("marks a weekly task cleaned on Nov 22 as 29 percent with 2 days left", () => {
    const snapshot = evaluateTask(
      task({
        name: "浴室",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: "2026-11-22",
      }),
      TODAY,
    );
    expect(snapshot.cleanliness).toBe(29);
    expect(snapshot.remainingDays).toBe(2);
    expect(snapshot.level).toBe("due");
  });

  it("marks a 3-month task cleaned on Nov 17 as 89 percent", () => {
    const snapshot = evaluateTask(
      task({
        name: "エアコンフィルター",
        cycle: { interval: 3, unit: "month" },
        lastCleanedOn: "2026-11-17",
      }),
      TODAY,
    );
    expect(snapshot.cycleDays).toBe(92);
    expect(snapshot.remainingDays).toBe(82);
    expect(snapshot.cleanliness).toBe(89);
    expect(snapshot.level).toBe("fresh");
  });

  it("treats the due date itself as due today", () => {
    const snapshot = evaluateTask(
      task({
        name: "レンジフード",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: "2026-11-13",
      }),
      TODAY,
    );
    expect(snapshot.cleanliness).toBe(0);
    expect(snapshot.overdueDays).toBe(0);
    expect(snapshot.level).toBe("dueToday");
  });

  it("treats a missing last date as never cleaned", () => {
    const snapshot = evaluateTask(
      task({
        name: "窓",
        cycle: { interval: 1, unit: "month" },
        lastCleanedOn: null,
      }),
      TODAY,
    );
    expect(snapshot.level).toBe("never");
    expect(snapshot.cleanliness).toBe(0);
  });
});

describe("sortTasks", () => {
  it("orders never, then overdue, then due today, then dirtier tasks", () => {
    const tasks = [
      task({
        name: "エアコンフィルター",
        cycle: { interval: 3, unit: "month" },
        lastCleanedOn: "2026-11-17",
      }),
      task({
        name: "浴室",
        cycle: { interval: 1, unit: "week" },
        lastCleanedOn: "2026-11-22",
      }),
      task({
        name: "レンジフード",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: "2026-11-13",
      }),
      task({
        name: "排水口",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: "2026-11-07",
      }),
      task({
        name: "窓",
        cycle: { interval: 1, unit: "month" },
        lastCleanedOn: null,
      }),
    ];

    expect(sortTasks(tasks, TODAY).map((item) => item.name)).toEqual([
      "窓",
      "排水口",
      "レンジフード",
      "浴室",
      "エアコンフィルター",
    ]);
  });
});

describe("orderTasksByIds", () => {
  it("keeps the frozen id order even after task contents change", () => {
    const bath = task({
      id: "bath",
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: "2026-11-22",
    });
    const drain = task({
      id: "drain",
      name: "排水口",
      cycle: { interval: 2, unit: "week" },
      lastCleanedOn: "2026-11-07",
    });
    const updatedBath = { ...bath, lastCleanedOn: TODAY, updatedAt: "2026-11-27T00:00:00.000Z" };

    expect(orderTasksByIds([updatedBath, drain], ["drain", "bath"]).map((item) => item.id)).toEqual([
      "drain",
      "bath",
    ]);
  });

  it("appends tasks that were added after the order was frozen", () => {
    const bath = task({
      id: "bath",
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: "2026-11-22",
    });
    const windowTask = task({
      id: "window",
      name: "窓",
      cycle: { interval: 1, unit: "month" },
      lastCleanedOn: null,
    });

    expect(orderTasksByIds([windowTask, bath], ["bath"]).map((item) => item.id)).toEqual([
      "bath",
      "window",
    ]);
  });

  it("drops ids that are no longer in the task list", () => {
    const bath = task({
      id: "bath",
      name: "浴室",
      cycle: { interval: 1, unit: "week" },
      lastCleanedOn: "2026-11-22",
    });

    expect(orderTasksByIds([bath], ["drain", "bath", "window"]).map((item) => item.id)).toEqual([
      "bath",
    ]);
  });
});
