"use client";

import { useEffect, useRef } from "react";

export const GUIDE_SEEN_KEY = "cleaning-pwa:guide-seen";

export function GuideDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || dialog.open) return;
    dialog.showModal();
    dialog.focus();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="guide-title"
      className="m-auto w-[min(100%-1.5rem,32rem)] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900"
      tabIndex={-1}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="guide-title" className="text-lg font-semibold text-slate-900">
          掃除管理の使い方
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          掃除のタイミングを管理し、掃除忘れを防ぐアプリです。
        </p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-800">
          <li>掃除タスク（場所・内容・周期など）を登録する</li>
          <li>清潔度を確認して、掃除のタイミングを把握する</li>
          <li>「掃除完了」を押して、掃除日と次回予定を更新する</li>
        </ol>
        <p className="mt-4 text-sm leading-6 text-slate-600">
          データはこのブラウザの中に保存され、サーバーには送られません。ブラウザのデータを消したときや、別の端末で開いたときは残らないことがあります。
        </p>
        <p className="mt-3 text-sm leading-6 break-all">
          <a
            className="font-medium text-teal-800 underline"
            href="https://github.com/Seiya-Ichikawa/cleaning-pwa"
            target="_blank"
            rel="noopener noreferrer"
          >
            https://github.com/Seiya-Ichikawa/cleaning-pwa
          </a>
        </p>
        <button
          type="button"
          className="mt-5 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
          onClick={() => dialogRef.current?.close()}
        >
          アプリを使い始める
        </button>
      </div>
    </dialog>
  );
}
