"use client";

import { useState } from "react";
import { RAMP } from "@/lib/quality-rules";

export type MatrixCell =
  | { kind: "evaluated"; step: 0 | 1 | 2 | 3; label: string; detail: string }
  | { kind: "missing"; label: string; detail: string }
  | { kind: "outside" }
  | { kind: "none" };


const MONTHS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

/** 12 x 31 grid: one row per month, one cell per day of the month. */
export function CoverageMatrix({ rows }: { rows: MatrixCell[][] }) {
  const [hover, setHover] = useState<{ month: number; day: number } | null>(null);
  const active = hover ? rows[hover.month][hover.day] : null;

  return (
    <div className="relative overflow-x-auto" onMouseLeave={() => setHover(null)}>
      <table className="w-full min-w-[760px] border-separate border-spacing-[3px]" role="grid" aria-label="Matriz diaria de cobertura">
        <thead>
          <tr>
            <th className="label-caps w-12 text-left font-semibold">Mes</th>
            {Array.from({ length: 31 }, (_, d) => (
              <th key={d} className="font-mono text-[10px] font-normal text-ink-secondary">
                {String(d + 1).padStart(2, "0")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, m) => (
            <tr key={m}>
              <th scope="row" className="pr-2 text-left font-mono text-[11px] font-normal text-ink-secondary">
                {MONTHS[m]}
              </th>
              {cells.map((cell, d) => {
                const isHover = hover?.month === m && hover?.day === d;
                let className = "h-5 rounded-[2px]";
                let style: React.CSSProperties | undefined;
                if (cell.kind === "evaluated") style = { background: RAMP[cell.step] };
                else if (cell.kind === "missing") className += " border border-ink-hatch bg-hatch";
                else if (cell.kind === "outside") className += " border border-hairline bg-mist";
                else className = "h-5";
                if (isHover) className += " outline outline-2 outline-ink";
                const interactive = cell.kind === "evaluated" || cell.kind === "missing";
                return (
                  <td
                    key={d}
                    className={className}
                    style={style}
                    onMouseEnter={interactive ? () => setHover({ month: m, day: d }) : undefined}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {active && (active.kind === "evaluated" || active.kind === "missing") ? (
        <div className="pointer-events-none absolute top-0 right-0 z-10 rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table shadow-sm">
          <span className="font-medium">{active.label}</span>
          <span className="text-ink-secondary"> · {active.detail}</span>
        </div>
      ) : null}
    </div>
  );
}
