import { describe, expect, it } from "vitest";
import { addCycle, addMonths, diffDays } from "@/lib/dates";

describe("dates", () => {
  it("clamps month ends", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
  });

  it("clamps leap day plus one year", () => {
    expect(addCycle("2024-02-29", { interval: 1, unit: "year" })).toBe("2025-02-28");
  });

  it("counts the sample cycle lengths", () => {
    expect(diffDays("2026-11-17", "2027-02-17")).toBe(92);
    expect(addCycle("2026-11-17", { interval: 3, unit: "month" })).toBe("2027-02-17");
    expect(addCycle("2026-11-22", { interval: 1, unit: "week" })).toBe("2026-11-29");
    expect(addCycle("2026-11-07", { interval: 2, unit: "week" })).toBe("2026-11-21");
  });
});
