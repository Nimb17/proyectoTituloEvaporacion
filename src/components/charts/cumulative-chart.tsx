"use client";

import { useState } from "react";
import { niceScale } from "./scale";

export type CumulativeDatum = {
  date: string;
  label: string;
  axisLabel: string;
  value: number;
  evaluated: boolean;
};

const WIDTH = 720;
const HEIGHT = 260;
const PAD = { top: 16, right: 12, bottom: 28 };

const format = (value: number, decimals = 0) =>
  value.toLocaleString("es-CL", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Running sum of evaporation. Stretches over days without data are dashed and
 * flat: they add nothing, and the line says so instead of hiding it.
 */
export function CumulativeChart({ data, unit }: { data: CumulativeDatum[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const { max, ticks } = niceScale(data.at(-1)?.value ?? 0);
  const tickLabels = ticks.map((t) => format(t));
  const left = 14 + 7 * Math.max(...tickLabels.map((l) => l.length));
  const innerW = WIDTH - left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));

  // Split into runs of evaluated / not evaluated days, each drawn as one path.
  const segments: { evaluated: boolean; d: string }[] = [];
  data.forEach((point, i) => {
    if (i === 0) return;
    const evaluated = point.evaluated;
    const last = segments.at(-1);
    const step = `L${x(i).toFixed(1)},${y(point.value).toFixed(1)}`;
    if (last && last.evaluated === evaluated) last.d += step;
    else segments.push({ evaluated, d: `M${x(i - 1).toFixed(1)},${y(data[i - 1].value).toFixed(1)}${step}` });
  });

  const active = hover === null ? null : data[hover];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Evaporación acumulada en ${unit}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const px = ((event.clientX - box.left) / box.width) * WIDTH;
          const i = Math.round(((px - left) / innerW) * (data.length - 1));
          setHover(Math.min(Math.max(i, 0), data.length - 1));
        }}
      >
        {ticks.map((t, i) => (
          <g key={t}>
            <line
              x1={left}
              x2={WIDTH - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-hairline)"
              strokeDasharray={t === 0 ? undefined : "2 4"}
            />
            <text x={left - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-secondary font-mono text-[11px]">
              {tickLabels[i]}
            </text>
          </g>
        ))}

        {data.map((d, i) =>
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text
              key={d.date}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
              className="fill-ink-secondary font-mono text-[11px]"
            >
              {d.axisLabel}
            </text>
          ) : null,
        )}

        {segments.map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill="none"
            stroke={s.evaluated ? "var(--color-huasco)" : "var(--color-ink-secondary)"}
            strokeWidth="2"
            strokeDasharray={s.evaluated ? undefined : "4 4"}
            strokeLinejoin="round"
          />
        ))}

        {active ? (
          <g>
            <line
              x1={x(hover!)}
              x2={x(hover!)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="var(--color-ink-hatch)"
            />
            <circle
              cx={x(hover!)}
              cy={y(active.value)}
              r="4.5"
              fill="var(--color-huasco)"
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
          </g>
        ) : null}
      </svg>

      {active ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table whitespace-nowrap shadow-sm"
          style={{ left: `${Math.min(Math.max((x(hover!) / WIDTH) * 100, 15), 85)}%` }}
        >
          <span className="font-medium">{active.label}</span>
          <span className="text-ink-secondary">
            {" "}
            · {format(active.value, 1)} {unit}
            {active.evaluated ? "" : " · día sin datos"}
          </span>
        </div>
      ) : null}
    </div>
  );
}
