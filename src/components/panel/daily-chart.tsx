"use client";

import { useState } from "react";

export type ChartDay = {
  date: string;
  label: string;
  axisLabel: string;
  value: number | null;
  detail: string;
};

const WIDTH = 720;
const HEIGHT = 260;
const PAD = { top: 24, right: 8, bottom: 28, left: 40 };

/** Round axis: at most 6 gridlines at 0.5 / 1 / 2 / 5 mm steps. */
function niceScale(value: number): { max: number; ticks: number[] } {
  const target = Math.max(value, 0.5);
  const step = [0.5, 1, 2, 5, 10].find((s) => Math.ceil(target / s) <= 5) ?? 20;
  const max = Math.ceil(target / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return { max, ticks };
}

/** Daily evaporation bars (mm/day). Days without enough data are hatched, never zero. */
export function DailyChart({ days }: { days: ChartDay[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = days.map((d) => d.value).filter((v): v is number => v !== null);
  const { max: maxValue, ticks } = niceScale(Math.max(0, ...values));
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(days.length, 1);
  const barW = Math.max(2, slot - 4);
  const y = (v: number) => PAD.top + innerH - (v / maxValue) * innerH;
  const maxIndex = values.length ? days.findIndex((d) => d.value === Math.max(...values)) : -1;
  const labelEvery = Math.ceil(days.length / 6);
  const active = hover === null ? null : days[hover];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label="Evaporación diaria en mm por día"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-ink-hatch)" strokeWidth="1.2" />
          </pattern>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-hairline)"
              strokeDasharray={t === 0 ? undefined : "2 4"}
            />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-secondary font-mono text-[11px]">
              {t.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </text>
          </g>
        ))}

        {days.map((day, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const top = day.value === null ? PAD.top : y(Math.max(day.value, 0));
          const height = PAD.top + innerH - top;
          return (
            <g key={day.date}>
              {day.value === null ? (
                <rect
                  x={x}
                  y={top}
                  width={barW}
                  height={height}
                  fill="url(#hatch)"
                  stroke="var(--color-ink-hatch)"
                  strokeWidth="1"
                />
              ) : (
                <rect
                  x={x}
                  y={top}
                  width={barW}
                  height={Math.max(height, 1)}
                  rx="2"
                  fill={i === maxIndex ? "var(--color-huasco-deep)" : "var(--color-huasco)"}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
              {i % labelEvery === 0 || i === days.length - 1 ? (
                <text
                  x={x + barW / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-ink-secondary font-mono text-[11px]"
                >
                  {day.axisLabel}
                </text>
              ) : null}
              {/* Hit target wider than the bar. */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
            </g>
          );
        })}

        {maxIndex >= 0 ? (
          <text
            x={Math.min(Math.max(PAD.left + maxIndex * slot + slot / 2, PAD.left + 60), WIDTH - 70)}
            y={y(days[maxIndex].value!) - 8}
            textAnchor="middle"
            className="fill-ink font-mono text-[11px] font-medium"
          >
            Máx. {days[maxIndex].value!.toLocaleString("es-CL", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} mm
            · {days[maxIndex].axisLabel}
          </text>
        ) : null}
      </svg>

      {active ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table whitespace-nowrap shadow-sm"
          style={{ left: `${((PAD.left + (hover! + 0.5) * slot) / WIDTH) * 100}%` }}
        >
          <span className="font-medium">{active.label}</span>
          <span className="text-ink-secondary"> · {active.detail}</span>
        </div>
      ) : null}
    </div>
  );
}
