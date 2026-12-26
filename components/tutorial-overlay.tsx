"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import {
  TUTORIAL_COPY,
  tutorialTargetName,
  type TutorialStepId,
} from "@/lib/tutorial";

const PAD = 8;

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function readTargetRect(step: TutorialStepId): Rect | null {
  const target = tutorialTargetName(step);
  if (!target) return null;

  const nodes = [
    document.querySelector(`[data-tutorial="${target}"]`),
    step === "share" ? document.querySelector('[data-tutorial="view-switch"]') : null,
  ].filter((node): node is Element => node instanceof Element);

  if (nodes.length === 0) return null;

  let top = Number.POSITIVE_INFINITY;
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    const box = node.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    top = Math.min(top, box.top);
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
    bottom = Math.max(bottom, box.bottom);
  }

  if (!Number.isFinite(top)) return null;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const paddedTop = Math.max(0, top - PAD);
  const paddedLeft = Math.max(0, left - PAD);
  const paddedRight = Math.min(viewportWidth, right + PAD);
  const paddedBottom = Math.min(viewportHeight, bottom + PAD);

  return {
    top: paddedTop,
    left: paddedLeft,
    width: Math.max(0, paddedRight - paddedLeft),
    height: Math.max(0, paddedBottom - paddedTop),
  };
}

function cardPlacement(hole: Rect | null): "top" | "bottom" | "center" {
  if (!hole) return "center";
  const holeBottom = hole.top + hole.height;
  const spaceBelow = window.innerHeight - holeBottom;
  const spaceAbove = hole.top;
  if (spaceBelow >= 220 || spaceBelow >= spaceAbove) return "bottom";
  return "top";
}

export function TutorialOverlay({
  step,
  stepIndex,
  stepCount,
  onNext,
  onSkip,
  onClose,
}: {
  step: TutorialStepId;
  stepIndex: number;
  stepCount: number;
  onNext: () => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const [hole, setHole] = useState<Rect | null>(null);
  const copy = TUTORIAL_COPY[step];
  const interactive = step === "add" || step === "form";
  const showNext = step === "intro" || step === "cleanliness" || step === "share";
  const showSkip = step !== "done";
  const placement = cardPlacement(hole);

  useLayoutEffect(() => {
    document.documentElement.dataset.tutorialStep = step;
    const focusTarget =
      step === "form"
        ? document.querySelector('[data-tutorial="save"]')
        : document.querySelector(`[data-tutorial="${tutorialTargetName(step) ?? ""}"]`);
    focusTarget?.scrollIntoView({ block: "center", inline: "nearest" });

    function update() {
      setHole(readTargetRect(step));
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const timer = window.setInterval(update, 200);
    return () => {
      delete document.documentElement.dataset.tutorialStep;
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.clearInterval(timer);
    };
  }, [step]);

  useEffect(() => {
    cardRef.current?.focus();
  }, [step]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (step === "done") onClose();
      else onSkip();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onSkip, step]);

  const blockers = hole
    ? [
        { top: 0, left: 0, width: "100%", height: hole.top },
        {
          top: hole.top + hole.height,
          left: 0,
          width: "100%",
          height: Math.max(0, window.innerHeight - hole.top - hole.height),
        },
        { top: hole.top, left: 0, width: hole.left, height: hole.height },
        {
          top: hole.top,
          left: hole.left + hole.width,
          width: Math.max(0, window.innerWidth - hole.left - hole.width),
          height: hole.height,
        },
      ]
    : [{ top: 0, left: 0, width: "100%", height: "100%" }];

  return (
    <div className="tutorial-root" role="presentation">
      {blockers.map((block, index) => (
        <div
          key={index}
          className="tutorial-blocker"
          style={{
            top: block.top,
            left: block.left,
            width: block.width,
            height: block.height,
          }}
        />
      ))}
      {hole ? (
        <div
          className="tutorial-hole"
          style={{
            top: hole.top,
            left: hole.left,
            width: hole.width,
            height: hole.height,
          }}
        />
      ) : (
        <div className="tutorial-backdrop" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`tutorial-card rounded-2xl border border-slate-200 bg-white px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-900 shadow-lg ${
          placement === "center"
            ? "tutorial-card-center"
            : placement === "top"
              ? "tutorial-card-top"
              : "tutorial-card-bottom"
        } ${prefersReducedMotion() ? "" : "tutorial-card-in"}`}
      >
        <p className="text-xs font-medium text-slate-500">
          {stepIndex + 1} / {stepCount}
        </p>
        <h2 id={titleId} className="mt-1 text-lg font-semibold text-slate-900">
          {copy.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">{copy.body}</p>
        {interactive ? (
          <p className="mt-3 text-sm leading-6 text-slate-600">
            明るい部分を操作すると次へ進みます。
          </p>
        ) : null}
        <div className="mt-5 flex flex-col gap-2">
          {step === "done" ? (
            <button
              type="button"
              className="pressable pressable-solid min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
              onClick={onClose}
            >
              閉じる
            </button>
          ) : null}
          {showNext ? (
            <button
              type="button"
              className="pressable pressable-solid min-h-11 w-full rounded-xl bg-teal-800 text-sm font-semibold text-white"
              onClick={onNext}
            >
              {step === "intro" ? "はじめる" : "次へ"}
            </button>
          ) : null}
          {showSkip ? (
            <button
              type="button"
              className="pressable min-h-11 w-full rounded-xl text-sm font-semibold text-slate-700"
              onClick={onSkip}
            >
              スキップ
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
