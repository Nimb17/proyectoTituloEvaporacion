import type { ReactNode } from "react";

export function MetricTile({
  label,
  value,
  unit,
  corner,
  footer,
}: {
  label: string;
  value: string;
  unit: string;
  corner?: ReactNode;
  footer: ReactNode;
}) {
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
      </div>
      <p className="mt-4 border-t border-hairline pt-2 text-body-sm text-ink-secondary">{footer}</p>
    </div>
  );
}
