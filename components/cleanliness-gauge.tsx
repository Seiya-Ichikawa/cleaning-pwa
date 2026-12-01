import { useLayoutEffect, useState } from "react";
import { FRESH_AT, SOON_AT } from "@/lib/cleanliness";
import { gaugeClass, gaugeWidth } from "@/lib/labels";
import type { CleanlinessSnapshot } from "@/lib/types";

const THRESHOLD_MARKS = [SOON_AT, FRESH_AT] as const;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function CleanlinessGauge({
  snapshot,
  burst = 0,
}: {
  snapshot: CleanlinessSnapshot;
  burst?: number;
}) {
  const width = gaugeWidth(snapshot);
  const [shown, setShown] = useState(prefersReducedMotion);

  useLayoutEffect(() => {
    if (shown) return;
    const frame = window.requestAnimationFrame(() => setShown(true));
    return () => window.cancelAnimationFrame(frame);
  }, [shown]);

  return (
    <div className="relative h-3.5">
      <div
        className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200"
        role="meter"
        aria-label="清潔度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={snapshot.cleanliness}
      >
        <div
          className={`gauge-fill h-full rounded-full ${gaugeClass(snapshot.level)}`}
          style={{ width: shown ? `${width}%` : "0%" }}
        >
          {burst > 0 ? <span key={burst} className="gauge-sheen" aria-hidden /> : null}
        </div>
      </div>
      {THRESHOLD_MARKS.map((mark) => (
        <span
          key={mark}
          aria-hidden
          className="pointer-events-none absolute top-0 bottom-0 w-1 -translate-x-1/2 bg-white"
          style={{ left: `${mark}%` }}
        >
          <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-slate-800" />
        </span>
      ))}
      <span className="sr-only">
        色の境界は{SOON_AT}%と{FRESH_AT}%
      </span>
    </div>
  );
}
