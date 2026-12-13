import { describe, expect, it } from "vitest";
import { normalizeSupabaseUrl } from "@/lib/storage/supabase-url";

describe("normalizeSupabaseUrl", () => {
  it("keeps a project origin and drops a REST path", () => {
    expect(normalizeSupabaseUrl("https://example.supabase.co")).toBe(
      "https://example.supabase.co",
    );
    expect(normalizeSupabaseUrl("https://example.supabase.co/")).toBe(
      "https://example.supabase.co",
    );
    expect(normalizeSupabaseUrl("https://example.supabase.co/rest/v1")).toBe(
      "https://example.supabase.co",
    );
    expect(normalizeSupabaseUrl(" https://example.supabase.co/rest/v1/ ")).toBe(
      "https://example.supabase.co",
    );
  });
});
