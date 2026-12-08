"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { EditTask } from "@/components/task-form";

function EditTaskFromParams() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : params.id?.[0];
  if (!id) return null;
  return <EditTask id={id} />;
}

export default function EditTaskPage() {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-sm text-slate-600">読み込み中</p>}>
      <EditTaskFromParams />
    </Suspense>
  );
}
