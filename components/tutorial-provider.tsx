"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { sortTasks } from "@/lib/sort";
import {
  buildTutorialSteps,
  findAddedTaskId,
  nextTutorialStep,
  shouldSkipAddSteps,
  writeTutorialSeen,
  type TutorialStepId,
} from "@/lib/tutorial";
import { TutorialOverlay } from "@/components/tutorial-overlay";
import { useTasks } from "@/components/task-provider";

interface TutorialContextValue {
  active: boolean;
  targetTaskId: string | null;
  startTutorial: () => void;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function subscribeDom(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  window.addEventListener("popstate", onStoreChange);
  return () => {
    observer.disconnect();
    window.removeEventListener("popstate", onStoreChange);
  };
}

function createFormOpen() {
  return Boolean(document.querySelector('[data-tutorial="form"]'));
}

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const { tasks, today, shareEnabled } = useTasks();
  const formOpen = useSyncExternalStore(subscribeDom, createFormOpen, () => false);
  const [active, setActive] = useState(false);
  const [steps, setSteps] = useState<TutorialStepId[]>([]);
  const [step, setStep] = useState<TutorialStepId>("intro");
  const [baselineIds, setBaselineIds] = useState<string[]>([]);
  const [targetTaskId, setTargetTaskId] = useState<string | null>(null);
  const [skipAdd, setSkipAdd] = useState(false);

  const addedId =
    tasks === null
      ? null
      : findAddedTaskId(
          baselineIds,
          tasks.map((task) => task.id),
        );
  const orderedFirstId =
    tasks && tasks.length > 0
      ? (today === null ? tasks : sortTasks(tasks, today))[0]?.id ?? tasks[0].id
      : null;

  if (active && tasks !== null) {
    if (step === "add" && formOpen) {
      setStep("form");
    } else if (step === "form" && addedId) {
      if (targetTaskId !== addedId) setTargetTaskId(addedId);
      setStep("cleanliness");
    } else if (step === "form" && !formOpen) {
      setStep("add");
    } else if (step === "cleanliness" && addedId && targetTaskId !== addedId) {
      setTargetTaskId(addedId);
    } else if (
      (step === "cleanliness" || skipAdd) &&
      !targetTaskId &&
      orderedFirstId
    ) {
      setTargetTaskId(orderedFirstId);
    }
  }

  const finish = useCallback(() => {
    writeTutorialSeen(browserStorage());
    setActive(false);
    setTargetTaskId(null);
    setSteps([]);
    setStep("intro");
  }, []);

  const startTutorial = useCallback(() => {
    if (tasks === null) return;
    const ids = tasks.map((task) => task.id);
    const planned = buildTutorialSteps({
      shareEnabled,
      taskCount: tasks.length,
    });
    const skip = shouldSkipAddSteps(tasks.length);
    const firstId =
      tasks.length > 0
        ? (today === null ? tasks : sortTasks(tasks, today))[0]?.id ?? tasks[0].id
        : null;
    setBaselineIds(ids);
    setSkipAdd(skip);
    setTargetTaskId(skip ? firstId : null);
    setSteps(planned);
    setStep("intro");
    setActive(true);
  }, [shareEnabled, tasks, today]);

  const goNext = useCallback(() => {
    const next = nextTutorialStep(steps, step);
    if (!next) {
      finish();
      return;
    }
    setStep(next);
  }, [finish, step, steps]);

  const value = useMemo<TutorialContextValue>(
    () => ({
      active,
      targetTaskId: active ? targetTaskId : null,
      startTutorial,
    }),
    [active, startTutorial, targetTaskId],
  );

  const stepIndex = Math.max(0, steps.indexOf(step));

  return (
    <TutorialContext.Provider value={value}>
      {children}
      {active && steps.length > 0 ? (
        <TutorialOverlay
          step={step}
          stepIndex={stepIndex}
          stepCount={steps.length}
          onNext={goNext}
          onSkip={finish}
          onClose={finish}
        />
      ) : null}
    </TutorialContext.Provider>
  );
}

export function useTutorial(): TutorialContextValue {
  const value = useContext(TutorialContext);
  if (!value) throw new Error("TutorialProvider の内側で使ってください");
  return value;
}
