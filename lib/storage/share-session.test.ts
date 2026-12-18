import { describe, expect, it } from "vitest";
import {
  parseShareSession,
  parseViewMode,
} from "@/lib/storage/share-session";

describe("parseViewMode", () => {
  it("defaults unknown values to personal", () => {
    expect(parseViewMode("shared")).toBe("shared");
    expect(parseViewMode("personal")).toBe("personal");
    expect(parseViewMode("other")).toBe("personal");
    expect(parseViewMode(null)).toBe("personal");
  });
});

describe("parseShareSession", () => {
  it("keeps a valid space and formatted code", () => {
    expect(
      parseShareSession({
        spaceId: "11111111-1111-4111-8111-111111111111",
        code: "ab3dk92mx4q2",
      }),
    ).toEqual({
      spaceId: "11111111-1111-4111-8111-111111111111",
      code: "ab3d-k92m-x4q2",
    });
  });

  it("drops an invalid space id", () => {
    expect(parseShareSession({ spaceId: "nope", code: "ab3d-k92m-x4q2" })).toBeNull();
  });
});
