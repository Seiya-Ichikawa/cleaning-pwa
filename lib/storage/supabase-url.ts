/**
 * Supabase クライアントはプロジェクトのオリジンだけを受け取る。
 * `https://xxx.supabase.co/rest/v1` のまま渡すと、認証が
 * `/rest/v1/auth/v1/signup` になり 404 になる。
 */
export function normalizeSupabaseUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Supabase の URL が正しくありません");
  }
  return url.origin;
}
