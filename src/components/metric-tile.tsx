import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

export type TileTrend = { direction: "up" | "down" | "flat"; text: string };

const TREND_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: ArrowRight } as const;

export function MetricTile({
  label,
  value,
  unit,
  corner,
  trend,
  footer,
}: {
  label: string;
  value: string;
  unit: string;
  corner?: ReactNode;
  /** Change against a recent reference. Neutral ink: up is not "good" and down is not "bad" here. */
  trend?: TileTrend | null;
  footer: ReactNode;
}) {
  const TrendIcon = trend ? TREND_ICON[trend.direction] : null;
  return (
    <div className="flex flex-col justify-between rounded-card border border-hairline bg-surface p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="label-caps">{label}</span>
          {corner}
        </div>
        <div className="mt-4 flex items-baseline">
          <span className="font-mono text-headline-xl font-medium">{value}</span>
          <span className="ml-2 font-mono text-body-lg text-ink-secondary">{unit}</span>
        </div>
        {/* null keeps the row (tiles in a grid stay aligned); undefined omits it. */}
        {trend !== undefined ? (
          <p className="mt-1 flex min-h-5 items-center gap-1 font-mono text-mono-table text-ink-secondary">
            {trend && TrendIcon ? (
              <>
                <TrendIcon className="size-3.5 shrink-0 text-ink" aria-hidden />
                {trend.text}
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <p className="mt-3 border-t border-hairline pt-2 text-body-sm text-ink-secondary">{footer}</p>
    </div>
  );
}
