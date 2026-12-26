"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationEvent } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import type { StorageMode } from "@/lib/types";

export const GUIDE_SEEN_KEY = "cleaning-pwa:guide-seen";

const CLOSE_FALLBACK_MS = 400;

export function GuideDialog({
  open,
  storageMode,
  shareEnabled = false,
  onClose,
  onStartTutorial,
}: {
  open: boolean;
  storageMode: StorageMode;
  shareEnabled?: boolean;
  onClose: () => void;
  onStartTutorial?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(() => open && prefersReducedMotion());
  const [closing, setClosing] = useState(false);
  const [seenOpen, setSeenOpen] = useState(open);

  if (open !== seenOpen) {
    setSeenOpen(open);
    if (open) {
      setVisible(prefersReducedMotion());
      setClosing(false);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) {
      dialog.showModal();
      dialog.focus();
    }
    if (visible) return;
    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open, visible]);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      const dialog = dialogRef.current;
      if (dialog?.open) dialog.close();
    }, CLOSE_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  function finishClose() {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    dialog.close();
  }

  function beginClose() {
    const dialog = dialogRef.current;
    if (!dialog?.open || closing) return;
    if (prefersReducedMotion()) {
      finishClose();
      return;
    }
    setClosing(true);
  }

  function onPanelAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (!closing) return;
    if (event.target !== event.currentTarget) return;
    if (event.animationName !== "dialog-out") return;
    finishClose();
  }

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="guide-title"
      className="guide-dialog m-auto w-[min(100%-1.5rem,32rem)] max-w-[calc(100vw-1.5rem)] border-0 bg-transparent p-0 text-slate-900"
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        beginClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) beginClose();
      }}
    >
      <div
        className={`guide-panel rounded-2xl border border-slate-200 bg-white ${
          visible ? "is-visible" : ""
        } ${closing ? "is-closing" : ""}`}
        onAnimationEnd={onPanelAnimationEnd}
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
            {shareEnabled ? (
              <li>
                「共有」から合言葉を発行するか、受け取った合言葉で参加する。参加後は一覧の「個人用」「共有」で表示を切り替える。共有中の一覧は、表示中の定期的な読み直しと「最新にする」で、ほかの人の変更を取り込む
              </li>
            ) : null}
          </ol>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {storageMode === "remote"
              ? "個人用のタスクは、いま使っているブラウザと結びついてクラウドに保存されます。共有中は、参加した人が同じリストを編集できます。サイトデータを消したときや、別のブラウザで開いたときは、これまでのタスクは表示されず、何もない状態から始まります。"
              : "データはこのブラウザの中に保存され、サーバーには送られません。ブラウザのデータを消したときや、別の端末で開いたときは残らないことがあります。"}
          </p>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            このアプリのソースコードは GitHub で公開しています。
          </p>
          <p className="mt-1 text-sm leading-6 break-all">
            <a
              className="font-medium text-teal-800 underline"
              href="https://github.com/Seiya-Ichikawa/cleaning-pwa"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub のリポジトリを見る
            </a>
          </p>
          <button
            type="button"
            className="pressable pressable-raise mt-5 min-h-11 w-full rounded-xl bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
            onClick={() => {
              onStartTutorial?.();
              beginClose();
            }}
          >
            チュートリアルを見る
          </button>
          <button
            type="button"
            className="pressable pressable-solid mt-2 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
            onClick={beginClose}
          >
            アプリを使い始める
          </button>
        </div>
      </div>
    </dialog>
  );
}
