import { describe, expect, it } from "vitest";
import {
  SHARE_CODE_FORMAT_MESSAGE,
  buildShareUrl,
  formatShareCode,
  normalizeShareCode,
  parseShareCodeFromHash,
  parseShareCodeInput,
} from "@/lib/share-code";

describe("normalizeShareCode", () => {
  it("accepts hyphenated, spaced, and uppercase codes", () => {
    expect(normalizeShareCode("ab3d-k92m-x4q2")).toBe("ab3dk92mx4q2");
    expect(normalizeShareCode(" AB3D K92M X4Q2 ")).toBe("ab3dk92mx4q2");
    expect(normalizeShareCode("ＡＢ３Ｄ-Ｋ９２Ｍ-Ｘ４Ｑ２")).toBe("ab3dk92mx4q2");
  });

  it("rejects ambiguous characters and wrong lengths", () => {
    expect(normalizeShareCode("ab3d-k92m-x4q0")).toBeNull();
    expect(normalizeShareCode("ab3d-k92m-x4qi")).toBeNull();
    expect(normalizeShareCode("short")).toBeNull();
    expect(normalizeShareCode("")).toBeNull();
  });
});

describe("parseShareCodeFromHash", () => {
  it("reads only the code fragment", () => {
    expect(parseShareCodeFromHash("#code=ab3d-k92m-x4q2")).toBe("ab3dk92mx4q2");
    expect(parseShareCodeFromHash("code=ab3dk92mx4q2")).toBe("ab3dk92mx4q2");
    expect(parseShareCodeFromHash("#other=1")).toBeNull();
    expect(parseShareCodeFromHash("#code=bad")).toBeNull();
  });
});

describe("parseShareCodeInput", () => {
  it("accepts a share URL and returns the formatted code", () => {
    expect(parseShareCodeInput("https://example.test/#code=ab3d-k92m-x4q2")).toEqual({
      ok: true,
      normalized: "ab3dk92mx4q2",
      formatted: "ab3d-k92m-x4q2",
    });
  });

  it("returns a format error for invalid input", () => {
    expect(parseShareCodeInput("not-a-code")).toEqual({
      ok: false,
      message: SHARE_CODE_FORMAT_MESSAGE,
    });
  });
});

describe("buildShareUrl", () => {
  it("puts the code in the hash so it is not sent as a query", () => {
    expect(buildShareUrl("https://example.test/", "ab3dk92mx4q2")).toBe(
      "https://example.test/#code=ab3d-k92m-x4q2",
    );
    expect(formatShareCode("ab3dk92mx4q2")).toBe("ab3d-k92m-x4q2");
  });
});
