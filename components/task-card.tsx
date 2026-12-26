"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationEvent, CSSProperties } from "react";
import Link from "next/link";
import { evaluateTask } from "@/lib/cleanliness";
import { formatDisplayDate } from "@/lib/dates";
import { cycleLabel, statusLabel } from "@/lib/labels";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import type { CleaningTask, IsoDate } from "@/lib/types";
import { CleanlinessGauge } from "@/components/cleanliness-gauge";
import { useTasks } from "@/components/task-provider";

const CELEBRATION_FALLBACK_MS = 1100;
const REDUCED_LABEL_MS = 600;

export function TaskCard({
  task,
  today,
  enterIndex = 0,
  tutorialTarget = false,
}: {
  task: CleaningTask;
  today: IsoDate;
  enterIndex?: number;
  tutorialTarget?: boolean;
}) {
  const { completeTask } = useTasks();
  const snapshot = evaluateTask(task, today);
  const next = snapshot.nextDueOn ? formatDisplayDate(snapshot.nextDueOn) : "未定";
  const pendingRef = useRef(false);
  const cooldownUntil = useRef(0);
  const cooldownTimer = useRef<number | null>(null);
  const [enterDelayMs] = useState(() => Math.min(Math.max(enterIndex, 0), 6) * 35);
  const [pending, setPending] = useState(false);
  const [cooling, setCooling] = useState(false);
  const [entering, setEntering] = useState(() => !prefersReducedMotion());
  const [seenUpdatedAt, setSeenUpdatedAt] = useState(task.updatedAt);
  const [armedAt, setArmedAt] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const celebrating = burst > 0;

  if (task.updatedAt !== seenUpdatedAt) {
    setSeenUpdatedAt(task.updatedAt);
    if (armedAt !== null && armedAt === seenUpdatedAt) {
      setArmedAt(null);
      setBurst((current) => current + 1);
    } else {
      setArmedAt(null);
      if (burst !== 0) setBurst(0);
    }
  }

  useEffect(() => {
    if (burst === 0) return;
    const delay = prefersReducedMotion() ? REDUCED_LABEL_MS : CELEBRATION_FALLBACK_MS;
    const timer = window.setTimeout(() => setBurst(0), delay);
    return () => window.clearTimeout(timer);
  }, [burst]);

  useEffect(
    () => () => {
      if (cooldownTimer.current !== null) window.clearTimeout(cooldownTimer.current);
    },
    [],
  );

  const enterStyle: CSSProperties | undefined =
    entering && enterDelayMs > 0
      ? { animationDelay: `${enterDelayMs}ms` }
      : undefined;

  function onCardAnimationEnd(event: AnimationEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.animationName !== "card-in") return;
    setEntering(false);
  }

  function onSparkAnimationEnd(event: AnimationEvent<HTMLSpanElement>) {
    if (event.animationName !== "spark") return;
    if (event.nativeEvent.pseudoElement !== "::after") return;
    setBurst(0);
  }

  function onComplete() {
    if (pendingRef.current || Date.now() < cooldownUntil.current) return;
    pendingRef.current = true;
    setPending(true);
    setArmedAt(task.updatedAt);
    void completeTask(task.id).then(
      () => {
        cooldownUntil.current = Date.now() + 1000;
        pendingRef.current = false;
        setPending(false);
        setCooling(true);
        cooldownTimer.current = window.setTimeout(() => {
          cooldownTimer.current = null;
          setCooling(false);
        }, 1000);
      },
      () => {
        setArmedAt(null);
        pendingRef.current = false;
        setPending(false);
      },
    );
  }

  return (
    <article
      data-tutorial={tutorialTarget ? "task-card" : undefined}
      className={`task-card relative min-w-0 rounded-2xl border border-slate-200 bg-white p-4 ${
        entering ? "is-entering" : ""
      } ${celebrating ? "is-celebrating" : ""}`}
      style={enterStyle}
      onAnimationEnd={onCardAnimationEnd}
    >
      <Link href={`/tasks/${task.id}`} className="block min-w-0">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-semibold leading-snug text-slate-900">
            {task.name}
          </h2>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
            {snapshot.cleanliness}%
          </p>
        </div>
        <p className="mt-1 text-sm text-slate-600">{cycleLabel(task.cycle)}</p>
        <div className="mt-3">
          <CleanlinessGauge snapshot={snapshot} burst={burst} />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium text-slate-800">{statusLabel(snapshot)}</p>
          <p className="shrink-0 text-sm font-medium text-slate-700">次回 {next}</p>
        </div>
      </Link>
      <button
        type="button"
        disabled={pending || cooling}
        className={`pressable mt-4 w-full rounded-xl ${pending ? "opacity-60" : ""}`}
        aria-label={celebrating ? `${task.name}を記録しました` : `${task.name}を掃除完了`}
        onClick={onComplete}
      >
        <span
          key={burst}
          className={`pressable-solid flex min-h-11 w-full items-center justify-center rounded-xl bg-teal-800 text-sm font-semibold text-white ${
            celebrating ? `is-success${prefersReducedMotion() ? "" : " pop"}` : ""
          }`}
        >
          {celebrating ? "記録しました" : "掃除完了"}
        </span>
      </button>
      {celebrating && !prefersReducedMotion() ? (
        <span
          key={burst}
          className="complete-spark"
          aria-hidden="true"
          onAnimationEnd={onSparkAnimationEnd}
        />
      ) : null}
    </article>
  );
}
