"use client";

import Link from "next/link";

export default function AppError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <div className="px-4 py-16">
      <h1 className="text-xl font-semibold text-slate-900">表示できませんでした</h1>
      <p className="mt-2 text-sm text-slate-600">
        しばらくしてから、もう一度試してください。
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          className="pressable pressable-solid min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white"
          onClick={() => retry()}
        >
          再試行
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm font-medium text-teal-800"
        >
          一覧へ
        </Link>
      </div>
    </div>
  );
}
