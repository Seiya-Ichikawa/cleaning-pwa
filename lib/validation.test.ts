import { describe, expect, it } from "vitest";
import {
  assertTaskInput,
  IMPORT_INVALID_MESSAGE,
  normalizeTaskName,
  parseImportPayload,
  parseTaskInput,
  parseTaskStore,
  TASK_LIMIT_MESSAGE,
} from "@/lib/validation";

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

describe("parseImportPayload", () => {
  const task = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "窓",
    cycle: { interval: 1, unit: "week" },
    lastCleanedOn: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };

  it("accepts a complete backup, including an empty list", () => {
    expect(parseImportPayload({ version: 1, tasks: [task] }).ok).toBe(true);
    expect(parseImportPayload({ version: 1, tasks: [] })).toEqual({
      ok: true,
      tasks: [],
    });
  });

  it("rejects a file that drops any record or exceeds 50 tasks", () => {
    expect(parseImportPayload({ version: 1, tasks: [task, { name: "壊れた" }] })).toEqual({
      ok: false,
      message: IMPORT_INVALID_MESSAGE,
    });
    expect(
      parseImportPayload({
        version: 1,
        tasks: Array.from({ length: 51 }, () => ({ ...task, id: crypto.randomUUID() })),
      }),
    ).toEqual({ ok: false, message: TASK_LIMIT_MESSAGE });
  });
});

describe("parseTaskInput boundaries", () => {
  it("rejects an empty name and a name longer than 40 characters", () => {
    const empty = parseTaskInput(
      { name: "   ", interval: "1", unit: "week", lastCleanedOn: null },
      TODAY,
    );
    const long = parseTaskInput(
      { name: "あ".repeat(41), interval: "1", unit: "week", lastCleanedOn: null },
      TODAY,
    );
    expect(empty).toMatchObject({
      ok: false,
      errors: [{ field: "name", message: "タスク名は1〜40文字にしてください" }],
    });
    expect(long).toMatchObject({
      ok: false,
      errors: [{ field: "name" }],
    });
  });

  it("rejects intervals outside 1 to 99", () => {
    for (const interval of ["0", "100"]) {
      const parsed = parseTaskInput(
        { name: "窓", interval, unit: "week", lastCleanedOn: null },
        TODAY,
      );
      expect(parsed).toMatchObject({
        ok: false,
        errors: [{ field: "interval", message: "周期は1〜99の整数にしてください" }],
      });
    }
  });

  it("rejects an unknown cycle unit", () => {
    const parsed = parseTaskInput(
      { name: "窓", interval: "1", unit: "hour", lastCleanedOn: null },
      TODAY,
    );
    expect(parsed).toMatchObject({
      ok: false,
      errors: [{ field: "unit", message: "周期の単位を選んでください" }],
    });
  });

  it("rejects a date string that is not a real calendar day", () => {
    const parsed = parseTaskInput(
      { name: "窓", interval: "1", unit: "week", lastCleanedOn: "2026-02-31" },
      TODAY,
    );
    expect(parsed).toMatchObject({
      ok: false,
      errors: [{ field: "lastCleanedOn", message: "前回の掃除日が正しくありません" }],
    });
  });
});

describe("assertTaskInput", () => {
  it("throws when the input fails validation", () => {
    expect(() =>
      assertTaskInput(
        { name: " ", cycle: { interval: 1, unit: "week" }, lastCleanedOn: null },
        TODAY,
      ),
    ).toThrow("タスク名は1〜40文字にしてください");
  });
});
