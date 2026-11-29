import { gaugeClass, gaugeWidth } from "@/lib/labels";
import type { CleanlinessSnapshot } from "@/lib/types";

export function CleanlinessGauge({ snapshot }: { snapshot: CleanlinessSnapshot }) {
  const width = gaugeWidth(snapshot);
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200"
      role="meter"
      aria-label="清潔度"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={snapshot.cleanliness}
    >
      <div
        className={`h-full rounded-full ${gaugeClass(snapshot.level)}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
