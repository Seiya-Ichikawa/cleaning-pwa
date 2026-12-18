import { describe, expect, it } from "vitest";
import { parseJoinSpaceResult } from "@/lib/storage/join-rpc";
import { RemoteRequestError, toUserFacingError } from "@/lib/storage/supabase-repository";

describe("parseJoinSpaceResult", () => {
  it("accepts the new success payload and the old space_id payload", () => {
    expect(
      parseJoinSpaceResult({
        ok: true,
        space_id: "11111111-1111-4111-8111-111111111111",
      }),
    ).toEqual({ spaceId: "11111111-1111-4111-8111-111111111111" });
    expect(
      parseJoinSpaceResult({
        space_id: "11111111-1111-4111-8111-111111111111",
      }),
    ).toEqual({ spaceId: "11111111-1111-4111-8111-111111111111" });
  });

  it("maps a committed join failure to the existing user-facing errors", () => {
    expect(() => parseJoinSpaceResult({ ok: false, error: "INVALID_CODE" })).toThrow(
      RemoteRequestError,
    );
    try {
      parseJoinSpaceResult({ ok: false, error: "INVALID_CODE" });
    } catch (error) {
      expect(toUserFacingError(error).message).toBe("合言葉が正しくありません");
    }
    try {
      parseJoinSpaceResult({ ok: false, error: "JOIN_RATE_LIMIT" });
    } catch (error) {
      expect(toUserFacingError(error).message).toBe("しばらくしてからやり直してください");
    }
  });
});
