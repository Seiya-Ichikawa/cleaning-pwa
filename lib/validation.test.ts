import { describe, expect, it } from "vitest";
import { normalizeTaskName, parseTaskInput, parseTaskStore } from "@/lib/validation";

const TODAY = "2026-11-27";

describe("normalizeTaskName", () => {
  it("strips control characters and keeps angle brackets as text", () => {
    expect(normalizeTaskName(" 窓\u0000<script>\u200B ")).toBe("窓<script>");
  });
});

describe("parseTaskInput", () => {
  it("rejects a future last-cleaned date", () => {
    const parsed = parseTaskInput(
      {
        name: "窓",
        interval: "1",
        unit: "week",
        lastCleanedOn: "2026-11-28",
      },
      TODAY,
    );
    expect(parsed.ok).toBe(false);
  });

  it("accepts an uncleaned task", () => {
    const parsed = parseTaskInput(
      { name: " 窓 ", interval: "２", unit: "week", lastCleanedOn: null },
      TODAY,
    );
    expect(parsed).toEqual({
      ok: true,
      value: {
        name: "窓",
        cycle: { interval: 2, unit: "week" },
        lastCleanedOn: null,
      },
    });
  });
});

describe("parseTaskStore", () => {
  it("drops invalid records and duplicate ids", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const parsed = parseTaskStore({
      version: 1,
      tasks: [
        {
          id,
          name: "窓",
          cycle: { interval: 1, unit: "week" },
          lastCleanedOn: null,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
        {
          id,
          name: "重複",
          cycle: { interval: 1, unit: "week" },
          lastCleanedOn: null,
          createdAt: "2026-11-01T00:00:00.000Z",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
        { name: "<img src=x onerror=alert(1)>" },
      ],
    });
    expect(parsed).toMatchObject({ ok: true, dropped: 2 });
    if (parsed.ok) expect(parsed.tasks.map((task) => task.name)).toEqual(["窓"]);
  });

  it("rejects an unknown store version", () => {
    expect(parseTaskStore({ version: 2, tasks: [] }).ok).toBe(false);
  });
});
