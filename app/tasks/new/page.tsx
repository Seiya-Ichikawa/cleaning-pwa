"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TaskForm } from "@/components/task-form";

function NewTaskForm() {
  const visit = useSearchParams().get("n") ?? "new";
  return <TaskForm key={visit} mode="create" />;
}

export default function NewTaskPage() {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-sm text-stone-500">読み込み中</p>}>
      <NewTaskForm />
    </Suspense>
  );
}
