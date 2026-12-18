/** 紛らわしい 0/o/1/i/l を除いた英数字。SQL の generate_share_code と同じ集合。 */
export const SHARE_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

const SHARE_CODE_PATTERN = /^[abcdefghjkmnpqrstuvwxyz23456789]{12}$/;

export const INVALID_SHARE_CODE_MESSAGE = "合言葉が正しくありません";
export const SHARE_CODE_FORMAT_MESSAGE = "合言葉の形式が正しくありません";

/** 表示用。正規化済みの12文字を xxxx-xxxx-xxxx にする。 */
export function formatShareCode(normalized: string): string {
  return `${normalized.slice(0, 4)}-${normalized.slice(4, 8)}-${normalized.slice(8, 12)}`;
}

/**
 * 入力や URL から合言葉を取り出す。
 * ハイフン・空白は除き、小文字の12文字にする。形式が違えば null。
 */
export function normalizeShareCode(raw: string): string | null {
  const trimmed = raw.normalize("NFKC").trim();
  if (!trimmed) return null;

  const fromHash = parseShareCodeFromHash(trimmed.startsWith("#") ? trimmed : `#${trimmed}`);
  const source = fromHash ?? extractCodeCandidate(trimmed);
  const normalized = source.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!SHARE_CODE_PATTERN.test(normalized)) return null;
  return normalized;
}

export function parseShareCodeInput(
  raw: string,
): { ok: true; normalized: string; formatted: string } | { ok: false; message: string } {
  const normalized = normalizeShareCode(raw);
  if (!normalized) {
    return { ok: false, message: SHARE_CODE_FORMAT_MESSAGE };
  }
  return { ok: true, normalized, formatted: formatShareCode(normalized) };
}

/** `#code=...` だけを見る。クエリやパスは見ない。 */
export function parseShareCodeFromHash(hash: string): string | null {
  const value = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!value) return null;
  const params = new URLSearchParams(value);
  const code = params.get("code");
  if (!code) return null;
  const normalized = code.normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!SHARE_CODE_PATTERN.test(normalized)) return null;
  return normalized;
}

export function buildShareUrl(origin: string, formattedOrNormalized: string): string {
  const parsed = parseShareCodeInput(formattedOrNormalized);
  if (!parsed.ok) {
    throw new Error(SHARE_CODE_FORMAT_MESSAGE);
  }
  const base = origin.replace(/\/$/, "");
  return `${base}/#code=${parsed.formatted}`;
}

function extractCodeCandidate(raw: string): string {
  try {
    const url = new URL(raw);
    const fromHash = parseShareCodeFromHash(url.hash);
    if (fromHash) return fromHash;
  } catch {
    // URL でなければ、入力そのものを合言葉として扱う。
  }
  return raw;
}
