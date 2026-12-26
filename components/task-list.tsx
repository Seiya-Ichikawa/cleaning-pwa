"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { orderTasksByIds, sortTasks } from "@/lib/sort";
import { normalizeShareCode, parseShareCodeFromHash } from "@/lib/share-code";
import { STORAGE_KEY } from "@/lib/storage/local-storage-repository";
import { GUIDE_SEEN_KEY, GuideDialog } from "@/components/guide-dialog";
import { ConfirmDialog, ShareDialog } from "@/components/share-dialog";
import { TaskCard } from "@/components/task-card";
import { useTasks } from "@/components/task-provider";
import { useTutorial } from "@/components/tutorial-provider";

function AddTaskLink({
  children,
  className,
  tutorialTarget = false,
}: {
  children: string;
  className: string;
  tutorialTarget?: boolean;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      data-tutorial={tutorialTarget ? "add" : undefined}
      onClick={() => router.push(`/tasks/new?n=${crypto.randomUUID()}`)}
    >
      {children}
    </button>
  );
}

function guideUnseen(): boolean {
  try {
    return localStorage.getItem(GUIDE_SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}

function markGuideSeen() {
  try {
    localStorage.setItem(GUIDE_SEEN_KEY, "1");
  } catch {
    // 保存できないブラウザでは、この表示のあいだだけ閉じる。
  }
}

function clearShareHash() {
  const url = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("hashchange"));
}

function subscribeHash(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  return () => window.removeEventListener("hashchange", onStoreChange);
}

function readHashCode() {
  return parseShareCodeFromHash(window.location.hash);
}

export function TaskList() {
  const {
    tasks,
    today,
    storageMode,
    reloadTasks,
    shareEnabled,
    viewMode,
    shareSession,
    createShare,
    joinShare,
    rotateShareCode,
    leaveShare,
    showPersonal,
    showShared,
  } = useTasks();
  const { startTutorial, targetTaskId } = useTutorial();
  const startTutorialAfterGuide = useRef(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [viewBusy, setViewBusy] = useState(false);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const viewingShared = shareEnabled && viewMode === "shared";
  const canSwitchView = shareEnabled && shareSession !== null;
  const [frozenIds, setFrozenIds] = useState<string[] | null>(null);
  const [orderViewMode, setOrderViewMode] = useState(viewMode);
  const viewChanged = viewMode !== orderViewMode;
  if (viewChanged) {
    setOrderViewMode(viewMode);
  }
  const activeFrozenIds = viewChanged ? null : frozenIds;
  const ordered = useMemo(() => {
    if (tasks === null || today === null) return null;
    if (activeFrozenIds === null) return sortTasks(tasks, today);
    return orderTasksByIds(tasks, activeFrozenIds);
  }, [activeFrozenIds, tasks, today]);
  if (ordered !== null) {
    const nextIds = ordered.map((task) => task.id);
    const idsMatch =
      frozenIds !== null &&
      !viewChanged &&
      frozenIds.length === nextIds.length &&
      frozenIds.every((id, index) => id === nextIds[index]);
    if (!idsMatch) setFrozenIds(nextIds);
  }
  const hashCode = useSyncExternalStore(subscribeHash, readHashCode, () => null);
  const [joinDismissed, setJoinDismissed] = useState(false);
  const [pendingSwitchJoin, setPendingSwitchJoin] = useState<string | null>(null);
  const handledSameSpace = useRef<string | null>(null);
  const invitedCode =
    !joinDismissed && shareEnabled && tasks !== null ? hashCode : null;
  const sessionCode = shareSession?.code
    ? normalizeShareCode(shareSession.code)
    : null;
  const alreadyInInvitedSpace =
    invitedCode !== null && sessionCode !== null && sessionCode === invitedCode;
  const pendingJoin =
    invitedCode !== null && !alreadyInInvitedSpace && !shareSession
      ? invitedCode
      : null;
  const pendingUrlSwitch =
    invitedCode !== null && !alreadyInInvitedSpace && shareSession
      ? invitedCode
      : null;
  const arrivalPending =
    hashCode !== null && !joinDismissed && (tasks === null || shareEnabled);

  useLayoutEffect(() => {
    return () => {
      setFrozenIds(null);
    };
  }, []);

  useEffect(() => {
    void reloadTasks();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      void reloadTasks();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void reloadTasks();
    };
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reloadTasks]);

  useEffect(() => {
    if (!shareEnabled || viewMode !== "shared") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadTasks();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [reloadTasks, shareEnabled, viewMode]);

  useEffect(() => {
    if (arrivalPending) return;
    const frame = window.requestAnimationFrame(() => {
      if (guideUnseen()) setGuideOpen(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [arrivalPending]);

  useEffect(() => {
    if (!alreadyInInvitedSpace || !invitedCode) return;
    if (handledSameSpace.current === invitedCode) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      void (async () => {
        try {
          if (viewMode !== "shared") await showShared();
        } catch {
          // 共有一覧を開けないときは、いまの画面のままハッシュだけ消す。
        }
        if (cancelled) return;
        handledSameSpace.current = invitedCode;
        clearShareHash();
      })();
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [alreadyInInvitedSpace, invitedCode, showShared, viewMode]);

  async function withShareBusy(action: () => Promise<void>) {
    setShareBusy(true);
    setShareError(null);
    try {
      await action();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "保存できませんでした";
      setShareError(message);
      throw caught;
    } finally {
      setShareBusy(false);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyNotice(`${label}をコピーしました`);
    } catch {
      throw new Error("コピーできませんでした");
    }
  }

  async function requestJoin(raw: string) {
    if (shareSession) {
      setPendingSwitchJoin(raw);
      return;
    }
    await joinShare(raw);
    setShareOpen(true);
  }

  async function switchView(next: "personal" | "shared") {
    if (viewBusy || viewMode === next) return;
    setViewBusy(true);
    try {
      if (next === "personal") await showPersonal();
      else await showShared();
    } catch {
      // 切り替え失敗は TaskProvider のエラー表示に任せる。
    } finally {
      setViewBusy(false);
    }
  }

  return (
    <>
      <header
        className={`sticky top-0 z-10 border-b px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-6 ${
          viewingShared
            ? "border-sky-200 bg-[#e4eef6]/95"
            : "border-slate-200 bg-[#eef3f1]/95"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">掃除</h1>
            {canSwitchView ? null : (
              <p className="text-xs text-slate-600">
                {viewMode === "shared" ? "共有中" : "個人用"}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {viewingShared ? (
              <button
                type="button"
                aria-label="最新にする"
                className="pressable pressable-raise inline-flex min-h-11 items-center rounded-full bg-white px-3 text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                onClick={() => {
                  setFrozenIds(null);
                  void reloadTasks();
                }}
              >
                最新にする
              </button>
            ) : null}
            {shareEnabled ? (
              <button
                type="button"
                data-tutorial="share"
                className="pressable pressable-raise inline-flex min-h-11 items-center rounded-full bg-white px-3 text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                onClick={() => {
                  setShareError(null);
                  setCopyNotice(null);
                  setShareOpen(true);
                }}
              >
                共有
              </button>
            ) : null}
            <button
              type="button"
              aria-label="使い方を見る"
              className="pressable pressable-raise inline-flex size-11 items-center justify-center rounded-full bg-white text-base font-semibold text-teal-800 ring-1 ring-slate-300"
              onClick={() => setGuideOpen(true)}
            >
              ?
            </button>
            <AddTaskLink
              tutorialTarget
              className="pressable pressable-solid inline-flex min-h-11 items-center rounded-full bg-teal-800 px-4 text-sm font-semibold text-white"
            >
              追加
            </AddTaskLink>
          </div>
        </div>
        {canSwitchView ? (
          <div
            role="tablist"
            aria-label="表示するリスト"
            data-tutorial="view-switch"
            className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-white/80 p-1 ring-1 ring-slate-300"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "personal"}
              disabled={viewBusy}
              className={`pressable min-h-11 rounded-xl text-sm font-semibold ${
                viewMode === "personal"
                  ? "pressable-solid bg-teal-800 text-white"
                  : "pressable-raise bg-transparent text-slate-700"
              }`}
              onClick={() => {
                void switchView("personal");
              }}
            >
              個人用
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "shared"}
              disabled={viewBusy}
              className={`pressable min-h-11 rounded-xl text-sm font-semibold ${
                viewMode === "shared"
                  ? "pressable-solid bg-teal-800 text-white"
                  : "pressable-raise bg-transparent text-slate-700"
              }`}
              onClick={() => {
                void switchView("shared");
              }}
            >
              共有
            </button>
          </div>
        ) : null}
      </header>
      {copyNotice ? (
        <p className="px-4 pt-3 text-sm text-teal-800" role="status">
          {copyNotice}
        </p>
      ) : null}
      {viewingShared ? (
        <p className="bg-[#e4eef6] px-4 pt-3 text-sm leading-6 text-slate-600">
          ほかの人の変更は自動では届きません。表示中は定期的に読み直し、「最新にする」でも取り込めます。
        </p>
      ) : null}
      <GuideDialog
        open={guideOpen}
        storageMode={storageMode}
        shareEnabled={shareEnabled}
        onStartTutorial={() => {
          startTutorialAfterGuide.current = true;
        }}
        onClose={() => {
          markGuideSeen();
          setGuideOpen(false);
          if (startTutorialAfterGuide.current) {
            startTutorialAfterGuide.current = false;
            startTutorial();
          }
        }}
      />
      {shareEnabled ? (
        <ShareDialog
          open={shareOpen}
          viewMode={viewMode}
          session={shareSession}
          busy={shareBusy}
          error={shareError}
          onClose={() => setShareOpen(false)}
          onCreate={(copyPersonal) => withShareBusy(() => createShare(copyPersonal))}
          onJoin={(raw) => withShareBusy(() => requestJoin(raw))}
          onCopy={copyText}
          onRotate={() => withShareBusy(() => rotateShareCode())}
          onLeave={() => withShareBusy(() => leaveShare())}
        />
      ) : null}
      <ConfirmDialog
        open={pendingJoin !== null}
        title="掃除管理に参加しますか"
        body="家族や同居人と、掃除のタイミングを一緒に見るアプリです。招待されたリストに参加すると、そのリストを編集できます。"
        confirmLabel="参加してはじめる"
        cancelLabel="今は参加しない"
        busy={shareBusy}
        onClose={() => {
          setJoinDismissed(true);
          clearShareHash();
        }}
        onConfirm={async () => {
          if (!pendingJoin) return;
          await withShareBusy(async () => {
            await joinShare(pendingJoin);
            markGuideSeen();
            setJoinDismissed(true);
            clearShareHash();
          });
        }}
      />
      <ConfirmDialog
        open={pendingSwitchJoin !== null || pendingUrlSwitch !== null}
        title="別の共有スペースに切り替えますか"
        body="いま参加している共有から抜けて、新しい合言葉のリストに移ります。"
        confirmLabel="切り替える"
        busy={shareBusy}
        onClose={() => {
          const fromUrl = pendingUrlSwitch !== null && pendingSwitchJoin === null;
          setPendingSwitchJoin(null);
          if (fromUrl) setJoinDismissed(true);
          clearShareHash();
        }}
        onConfirm={async () => {
          const code = pendingSwitchJoin ?? pendingUrlSwitch;
          if (!code) return;
          const fromUrl = pendingUrlSwitch !== null && pendingSwitchJoin === null;
          await withShareBusy(async () => {
            await joinShare(code);
            if (fromUrl) markGuideSeen();
            setPendingSwitchJoin(null);
            setJoinDismissed(true);
            clearShareHash();
          });
        }}
      />
      <main
        className={`grid flex-1 grid-cols-1 content-start gap-3 px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:gap-4 lg:px-6 ${
          viewingShared ? "bg-[#e4eef6]" : ""
        }`}
      >
        {ordered === null ? (
          <p className="text-sm text-slate-600 md:col-span-2">読み込み中</p>
        ) : ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center md:col-span-2">
            <p className="text-base font-medium text-slate-800">
              {viewingShared ? "共有のタスクはまだありません" : "タスクはまだありません"}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              名前と周期を登録すると、前回の掃除日からの清潔度を一覧で見られます。
            </p>
            <AddTaskLink className="pressable pressable-solid mt-5 inline-flex min-h-11 items-center rounded-full bg-teal-800 px-5 text-sm font-semibold text-white">
              最初のタスクを追加
            </AddTaskLink>
          </div>
        ) : today ? (
          ordered.map((task, index) => (
            <TaskCard
              key={task.id}
              task={task}
              today={today}
              enterIndex={index}
              tutorialTarget={task.id === targetTaskId}
            />
          ))
        ) : null}
      </main>
    </>
  );
}
