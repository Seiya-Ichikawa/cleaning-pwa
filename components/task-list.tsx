"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { sortTasks } from "@/lib/sort";
import { parseShareCodeFromHash } from "@/lib/share-code";
import { STORAGE_KEY } from "@/lib/storage/local-storage-repository";
import { GUIDE_SEEN_KEY, GuideDialog } from "@/components/guide-dialog";
import { ConfirmDialog, ShareDialog } from "@/components/share-dialog";
import { TaskCard } from "@/components/task-card";
import { useTasks } from "@/components/task-provider";

function AddTaskLink({
  children,
  className,
}: {
  children: string;
  className: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => router.push(`/tasks/new?n=${crypto.randomUUID()}`)}
    >
      {children}
    </button>
  );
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
  const ordered = tasks === null || today === null ? null : sortTasks(tasks, today);
  const [guideOpen, setGuideOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const hashCode = useSyncExternalStore(subscribeHash, readHashCode, () => null);
  const [joinDismissed, setJoinDismissed] = useState(false);
  const [pendingSwitchJoin, setPendingSwitchJoin] = useState<string | null>(null);
  const pendingJoin =
    !joinDismissed && shareEnabled && tasks !== null ? hashCode : null;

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
    const frame = window.requestAnimationFrame(() => {
      try {
        if (localStorage.getItem(GUIDE_SEEN_KEY) !== "1") setGuideOpen(true);
      } catch {
        setGuideOpen(true);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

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

  return (
    <>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-[#eef3f1]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:px-6">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">掃除</h1>
          <p className="text-xs text-slate-600">
            {viewMode === "shared" ? "共有中" : "個人用"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {shareEnabled ? (
            <>
              <button
                type="button"
                aria-label="一覧を更新"
                className="pressable pressable-raise inline-flex size-11 items-center justify-center rounded-full bg-white text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                onClick={() => {
                  void reloadTasks();
                }}
              >
                更新
              </button>
              <button
                type="button"
                className="pressable pressable-raise inline-flex min-h-11 items-center rounded-full bg-white px-3 text-sm font-semibold text-teal-800 ring-1 ring-slate-300"
                onClick={() => {
                  setShareError(null);
                  setCopyNotice(null);
                  setShareOpen(true);
                }}
              >
                共有
              </button>
            </>
          ) : null}
          <button
            type="button"
            aria-label="使い方を見る"
            className="pressable pressable-raise inline-flex size-11 items-center justify-center rounded-full bg-white text-base font-semibold text-teal-800 ring-1 ring-slate-300"
            onClick={() => setGuideOpen(true)}
          >
            ?
          </button>
          <AddTaskLink className="pressable pressable-solid inline-flex min-h-11 items-center rounded-full bg-teal-800 px-4 text-sm font-semibold text-white">
            追加
          </AddTaskLink>
        </div>
      </header>
      {copyNotice ? (
        <p className="px-4 pt-3 text-sm text-teal-800" role="status">
          {copyNotice}
        </p>
      ) : null}
      <GuideDialog
        open={guideOpen}
        storageMode={storageMode}
        shareEnabled={shareEnabled}
        onClose={() => {
          markGuideSeen();
          setGuideOpen(false);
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
          onShowPersonal={() => withShareBusy(() => showPersonal())}
          onShowShared={() => withShareBusy(() => showShared())}
        />
      ) : null}
      <ConfirmDialog
        open={pendingJoin !== null}
        title="共有スペースに参加しますか"
        body="合言葉の共有リストを表示します。個人用のタスクは残ります。"
        confirmLabel="参加する"
        busy={shareBusy}
        onClose={() => {
          setJoinDismissed(true);
          clearShareHash();
        }}
        onConfirm={async () => {
          if (!pendingJoin) return;
          await withShareBusy(async () => {
            if (shareSession) {
              setPendingSwitchJoin(pendingJoin);
              setJoinDismissed(true);
              return;
            }
            await joinShare(pendingJoin);
            setJoinDismissed(true);
            clearShareHash();
            setShareOpen(true);
          });
        }}
      />
      <ConfirmDialog
        open={pendingSwitchJoin !== null}
        title="別の共有スペースに切り替えますか"
        body="いま参加している共有から抜けて、新しい合言葉のリストに移ります。"
        confirmLabel="切り替える"
        busy={shareBusy}
        onClose={() => {
          setPendingSwitchJoin(null);
          clearShareHash();
        }}
        onConfirm={async () => {
          if (!pendingSwitchJoin) return;
          await withShareBusy(async () => {
            await joinShare(pendingSwitchJoin);
            setPendingSwitchJoin(null);
            clearShareHash();
            setShareOpen(true);
          });
        }}
      />
      <main className="grid flex-1 grid-cols-1 content-start gap-3 px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:gap-4 lg:px-6">
        {ordered === null ? (
          <p className="text-sm text-slate-600 md:col-span-2">読み込み中</p>
        ) : ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-10 text-center md:col-span-2">
            <p className="text-base font-medium text-slate-800">タスクはまだありません</p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              名前と周期を登録すると、前回の掃除日からの清潔度を一覧で見られます。
            </p>
            <AddTaskLink className="pressable pressable-solid mt-5 inline-flex min-h-11 items-center rounded-full bg-teal-800 px-5 text-sm font-semibold text-white">
              最初のタスクを追加
            </AddTaskLink>
          </div>
        ) : today ? (
          ordered.map((task, index) => (
            <TaskCard key={task.id} task={task} today={today} enterIndex={index} />
          ))
        ) : null}
      </main>
    </>
  );
}
