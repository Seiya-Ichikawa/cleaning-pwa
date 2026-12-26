import { MAX_TASKS } from "@/lib/validation";

export const TUTORIAL_SEEN_KEY = "cleaning-pwa:tutorial-seen";

export const TUTORIAL_STEP_IDS = [
  "intro",
  "add",
  "form",
  "cleanliness",
  "share",
  "done",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEP_IDS)[number];

export interface TutorialCopy {
  title: string;
  body: string;
}

export interface TutorialPlanInput {
  shareEnabled: boolean;
  taskCount: number;
}

export const TUTORIAL_COPY: Record<TutorialStepId, TutorialCopy> = {
  intro: {
    title: "本アプリの使い方",
    body: "タスクの追加、清潔度の見方を案内します。共有が使えるときは、その説明も出します。途中でスキップできます。",
  },
  add: {
    title: "タスクを追加する",
    body: "右上の「追加」を押して、登録画面を開きます。",
  },
  form: {
    title: "名前と周期を入れて保存する",
    body: "タスク名と周期を入れます。前回の掃除日を入れるか、「まだ掃除していない」を選び、「保存」を押します。",
  },
  cleanliness: {
    title: "清潔度と周期の見方",
    body: "前回の掃除からの日数と周期で、清潔度が決まります。余裕、もうすぐ、掃除予定などの状態と、次回予定日を確認できます。",
  },
  share: {
    title: "共有の使い方",
    body: "「共有」から合言葉を発行するか、受け取った合言葉や共有URLで参加できます。参加した人は同じリストを編集できます。参加後は一覧の「個人用」「共有」で表示を切り替えます。",
  },
  done: {
    title: "チュートリアルは以上です",
    body: "あとから「？」を開き、「チュートリアルを見る」で再度始められます。",
  },
};

export function parseTutorialSeen(raw: string | null): boolean {
  return raw === "1";
}

export function readTutorialSeen(storage: Storage | null): boolean {
  if (!storage) return false;
  try {
    return parseTutorialSeen(storage.getItem(TUTORIAL_SEEN_KEY));
  } catch {
    return false;
  }
}

export function writeTutorialSeen(storage: Storage | null): void {
  if (!storage) return;
  try {
    storage.setItem(TUTORIAL_SEEN_KEY, "1");
  } catch {
    // 保存できないときは、この表示のあいだだけ閉じる。
  }
}

export function shouldSkipAddSteps(taskCount: number): boolean {
  return taskCount >= MAX_TASKS;
}

export function findAddedTaskId(
  previousIds: readonly string[],
  currentIds: readonly string[],
): string | null {
  const previous = new Set(previousIds);
  return currentIds.find((id) => !previous.has(id)) ?? null;
}

export function buildTutorialSteps({
  shareEnabled,
  taskCount,
}: TutorialPlanInput): TutorialStepId[] {
  const steps: TutorialStepId[] = ["intro"];
  const skipAdd = shouldSkipAddSteps(taskCount);

  if (!skipAdd) {
    steps.push("add", "form");
  }
  if (skipAdd ? taskCount > 0 : true) {
    steps.push("cleanliness");
  }
  if (shareEnabled) {
    steps.push("share");
  }
  steps.push("done");
  return steps;
}

export function nextTutorialStep(
  steps: readonly TutorialStepId[],
  current: TutorialStepId,
): TutorialStepId | null {
  const index = steps.indexOf(current);
  if (index < 0 || index >= steps.length - 1) return null;
  return steps[index + 1] ?? null;
}

export function tutorialTargetName(
  step: TutorialStepId,
): "add" | "form" | "task-card" | "share" | null {
  switch (step) {
    case "add":
      return "add";
    case "form":
      return "form";
    case "cleanliness":
      return "task-card";
    case "share":
      return "share";
    default:
      return null;
  }
}
