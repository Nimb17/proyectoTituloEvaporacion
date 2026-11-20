"use client";

import { useState } from "react";

export type StripDay = { date: string; label: string; evaluated: boolean; detail: string };

/** One bar per day: teal when evaluated, hatched when there was not enough data. */
export function CoverageStrip({ days }: { days: StripDay[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const active = hover === null ? null : days[hover];

  return (
    <div className="relative">
      <div
        className={`flex h-12 items-end rounded border border-hairline bg-mist p-1 ${
          days.length > 120 ? "gap-0" : "gap-[2px]"
        }`}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`${days.filter((d) => d.evaluated).length} de ${days.length} días evaluados`}
      >
        {days.map((day, index) => (
          <div
            key={day.date}
            className="flex h-full flex-1 items-end"
            onMouseEnter={() => setHover(index)}
          >
            <div
              className={`h-full w-full ${days.length > 120 ? "" : "rounded-[2px]"} ${
                day.evaluated ? "bg-huasco" : days.length > 120 ? "bg-ink-hatch" : "border border-ink-hatch bg-hatch"
              } ${hover === index ? "opacity-60" : ""}`}
            />
          </div>
        ))}
      </div>
      {active ? (
        <div
          className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table whitespace-nowrap shadow-sm"
          style={{ left: `${((hover! + 0.5) / days.length) * 100}%` }}
        >
          <span className="font-medium">{active.label}</span>
          <span className="text-ink-secondary"> · {active.detail}</span>
        </div>
      ) : null}
    </div>
  );
}
