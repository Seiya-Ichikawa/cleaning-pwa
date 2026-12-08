import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "ページが見つかりません",
};

export default function NotFound() {
  return (
    <div className="px-4 py-16">
      <h1 className="text-xl font-semibold text-slate-900">ページが見つかりません</h1>
      <p className="mt-2 text-sm text-slate-600">
        アドレスを確認するか、一覧に戻ってください。
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-teal-800"
      >
        一覧へ
      </Link>
    </div>
  );
}
