"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationEvent } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { buildShareUrl } from "@/lib/share-code";
import type { ShareSession, ViewMode } from "@/lib/storage/share-session";

const CLOSE_FALLBACK_MS = 400;

export function ShareDialog({
  open,
  viewMode,
  session,
  busy,
  error,
  onClose,
  onCreate,
  onJoin,
  onCopy,
  onRotate,
  onLeave,
  onShowPersonal,
  onShowShared,
}: {
  open: boolean;
  viewMode: ViewMode;
  session: ShareSession | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (copyPersonal: boolean) => Promise<void>;
  onJoin: (raw: string) => Promise<void>;
  onCopy: (value: string, label: string) => Promise<void>;
  onRotate: () => Promise<void>;
  onLeave: () => Promise<void>;
  onShowPersonal: () => Promise<void>;
  onShowShared: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(() => open && prefersReducedMotion());
  const [closing, setClosing] = useState(false);
  const [seenOpen, setSeenOpen] = useState(open);
  const [joinInput, setJoinInput] = useState("");
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (open !== seenOpen) {
    setSeenOpen(open);
    if (open) {
      setVisible(prefersReducedMotion());
      setClosing(false);
      setConfirmRotate(false);
      setConfirmLeave(false);
      setLocalError(null);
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

  async function run(action: () => Promise<void>) {
    setLocalError(null);
    try {
      await action();
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : "保存できませんでした");
    }
  }

  if (!open) return null;

  const shareUrl =
    session?.code && typeof window !== "undefined"
      ? buildShareUrl(window.location.origin, session.code)
      : null;
  const message = localError ?? error;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-title"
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
          <h2 id="share-title" className="text-lg font-semibold text-slate-900">
            タスクの共有
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">
            合言葉を知っている人は、同じ共有リストを追加・完了・編集・削除できます。個人用のタスクはそのまま残ります。
          </p>

          {session ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium text-slate-800">
                {viewMode === "shared" ? "いま共有リストを表示しています" : "共有スペースに参加中です"}
              </p>
              {session.code ? (
                <>
                  <p className="rounded-xl bg-slate-50 px-3 py-3 text-center font-mono text-lg tracking-wide text-slate-900">
                    {session.code}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className="pressable pressable-raise min-h-11 rounded-xl bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                      onClick={() => void run(() => onCopy(session.code ?? "", "合言葉"))}
                    >
                      合言葉をコピー
                    </button>
                    <button
                      type="button"
                      disabled={busy || !shareUrl}
                      className="pressable pressable-raise min-h-11 rounded-xl bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                      onClick={() => void run(() => onCopy(shareUrl ?? "", "共有URL"))}
                    >
                      URLをコピー
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm leading-6 text-slate-600">
                  この端末には合言葉が残っていません。再発行すると新しい合言葉を表示できます。古い合言葉は使えなくなります。
                </p>
              )}
              {viewMode === "shared" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable pressable-raise min-h-11 w-full rounded-xl bg-white text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                  onClick={() => void run(onShowPersonal)}
                >
                  個人用に戻る
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable pressable-solid min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
                  onClick={() => void run(onShowShared)}
                >
                  共有リストを表示
                </button>
              )}
              {confirmRotate ? (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable pressable-danger min-h-11 w-full rounded-xl bg-red-700 text-sm font-semibold text-white"
                  onClick={() =>
                    void run(async () => {
                      await onRotate();
                      setConfirmRotate(false);
                    })
                  }
                >
                  再発行する
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable min-h-11 w-full rounded-xl text-sm font-semibold text-red-700"
                  onClick={() => setConfirmRotate(true)}
                >
                  合言葉を再発行
                </button>
              )}
              {confirmLeave ? (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable pressable-danger min-h-11 w-full rounded-xl bg-red-700 text-sm font-semibold text-white"
                  onClick={() =>
                    void run(async () => {
                      await onLeave();
                      setConfirmLeave(false);
                    })
                  }
                >
                  共有から抜ける
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="pressable min-h-11 w-full rounded-xl text-sm font-semibold text-red-700"
                  onClick={() => setConfirmLeave(true)}
                >
                  共有から抜ける
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <button
                type="button"
                disabled={busy}
                className="pressable pressable-solid min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
                onClick={() => void run(() => onCreate(true))}
              >
                個人タスクをコピーして共有開始
              </button>
              <button
                type="button"
                disabled={busy}
                className="pressable pressable-raise min-h-11 w-full rounded-xl bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                onClick={() => void run(() => onCreate(false))}
              >
                空の共有スペースを作る
              </button>
            </div>
          )}

          <form
            className="mt-5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => onJoin(joinInput));
            }}
          >
            <label className="flex flex-col gap-2 text-sm font-medium text-slate-800">
              合言葉または共有URLで参加
              <input
                value={joinInput}
                onChange={(event) => setJoinInput(event.target.value)}
                autoComplete="off"
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="pressable pressable-raise min-h-11 w-full rounded-xl bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
            >
              参加する
            </button>
          </form>

          {message ? (
            <p className="mt-3 text-sm text-red-800" role="alert">
              {message}
            </p>
          ) : null}

          <button
            type="button"
            className="pressable pressable-solid mt-5 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
            onClick={beginClose}
          >
            閉じる
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = "キャンセル",
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-title"
      className="guide-dialog m-auto w-[min(100%-1.5rem,32rem)] max-w-[calc(100vw-1.5rem)] border-0 bg-transparent p-0 text-slate-900"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
    >
      <div className="guide-panel is-visible rounded-2xl border border-slate-200 bg-white px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="confirm-title" className="text-lg font-semibold text-slate-900">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">{body}</p>
        <button
          type="button"
          disabled={busy}
          className="pressable pressable-solid mt-5 min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
          onClick={() => void onConfirm()}
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          className="pressable mt-2 min-h-11 w-full rounded-xl text-sm font-semibold text-slate-700"
          onClick={onClose}
        >
          {cancelLabel}
        </button>
      </div>
    </dialog>
  );
}
