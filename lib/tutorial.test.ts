import { describe, expect, it } from "vitest";
import { MAX_TASKS } from "@/lib/validation";
import {
  TUTORIAL_SEEN_KEY,
  buildTutorialSteps,
  findAddedTaskId,
  nextTutorialStep,
  parseTutorialSeen,
  readTutorialSeen,
  shouldSkipAddSteps,
  tutorialTargetName,
  writeTutorialSeen,
} from "@/lib/tutorial";

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.get(key) ?? null;
  }

  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

describe("parseTutorialSeen", () => {
  it("treats only the stored completion flag as seen", () => {
    expect(parseTutorialSeen("1")).toBe(true);
    expect(parseTutorialSeen("0")).toBe(false);
    expect(parseTutorialSeen("true")).toBe(false);
    expect(parseTutorialSeen(null)).toBe(false);
  });
});

describe("tutorial seen storage", () => {
  it("reads unseen when the value is missing or invalid", () => {
    const storage = new MemoryStorage();
    expect(readTutorialSeen(storage)).toBe(false);
    storage.setItem(TUTORIAL_SEEN_KEY, "done");
    expect(readTutorialSeen(storage)).toBe(false);
  });

  it("writes the completion flag", () => {
    const storage = new MemoryStorage();
    writeTutorialSeen(storage);
    expect(storage.getItem(TUTORIAL_SEEN_KEY)).toBe("1");
    expect(readTutorialSeen(storage)).toBe(true);
  });

  it("stays usable when storage is missing", () => {
    expect(readTutorialSeen(null)).toBe(false);
    expect(() => writeTutorialSeen(null)).not.toThrow();
  });
});

describe("buildTutorialSteps", () => {
  it("requires adding a task when the list is below the limit", () => {
    expect(buildTutorialSteps({ shareEnabled: false, taskCount: 0 })).toEqual([
      "intro",
      "add",
      "form",
      "cleanliness",
      "done",
    ]);
    expect(buildTutorialSteps({ shareEnabled: true, taskCount: 3 })).toEqual([
      "intro",
      "add",
      "form",
      "cleanliness",
      "share",
      "done",
    ]);
  });

  it("skips adding at the task limit and uses an existing card", () => {
    expect(shouldSkipAddSteps(MAX_TASKS)).toBe(true);
    expect(
      buildTutorialSteps({ shareEnabled: false, taskCount: MAX_TASKS }),
    ).toEqual(["intro", "cleanliness", "done"]);
  });
});

describe("findAddedTaskId", () => {
  it("returns the id that was not present at the start", () => {
    expect(findAddedTaskId(["a", "b"], ["a", "b", "c"])).toBe("c");
    expect(findAddedTaskId(["a"], ["a"])).toBeNull();
  });
});

describe("nextTutorialStep", () => {
  it("advances through the planned steps", () => {
    const steps = buildTutorialSteps({ shareEnabled: false, taskCount: 0 });
    expect(nextTutorialStep(steps, "intro")).toBe("add");
    expect(nextTutorialStep(steps, "form")).toBe("cleanliness");
    expect(nextTutorialStep(steps, "done")).toBeNull();
  });
});

describe("tutorialTargetName", () => {
  it("maps interactive steps to spotlight targets", () => {
    expect(tutorialTargetName("add")).toBe("add");
    expect(tutorialTargetName("form")).toBe("form");
    expect(tutorialTargetName("cleanliness")).toBe("task-card");
    expect(tutorialTargetName("share")).toBe("share");
    expect(tutorialTargetName("intro")).toBeNull();
  });
});
