"use client";

import { useState } from "react";
import { niceScale } from "./scale";

export type BarState = "ok" | "partial" | "missing";

export type BarDatum = {
  key: string;
  /** Tooltip title, e.g. "19 nov 2026". */
  label: string;
  /** Short x-axis label, e.g. "19 nov". */
  axisLabel: string;
  value: number | null;
  state: BarState;
  detail: string;
};

const WIDTH = 720;
const HEIGHT = 260;
const PAD = { top: 26, right: 8, bottom: 28 };

const format = (value: number, decimals: number) =>
  value.toLocaleString("es-CL", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Single-series bars on one axis.
 *   ok      -> solid teal
 *   partial -> outlined, hatched: a sum of evaluated days below 90 % coverage
 *   missing -> full-height hatch: no data, never drawn as zero
 */
export function BarChart({
  data,
  unit,
  decimals = 1,
  axisDecimals = decimals,
  ariaLabel,
}: {
  data: BarDatum[];
  unit: string;
  decimals?: number;
  axisDecimals?: number;
  ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.filter((d) => d.state !== "missing" && d.value !== null).map((d) => d.value!);
  const { max, ticks } = niceScale(Math.max(0, ...values));
  const tickLabels = ticks.map((t) => format(t, axisDecimals));
  const left = 14 + 7 * Math.max(...tickLabels.map((l) => l.length));
  const innerW = WIDTH - left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(data.length, 1);
  const gap = data.length > 60 ? 1 : 3;
  const barW = Math.max(1, slot - gap);
  const y = (v: number) => PAD.top + innerH - (Math.max(v, 0) / max) * innerH;
  const okValues = data.filter((d) => d.state === "ok" && d.value !== null);
  const peak = okValues.length ? okValues.reduce((a, b) => (b.value! > a.value! ? b : a)) : null;
  const peakIndex = peak ? data.indexOf(peak) : -1;
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  const active = hover === null ? null : data[hover];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <pattern id="bar-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-ink-hatch)" strokeWidth="1.2" />
          </pattern>
        </defs>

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

        {data.map((d, i) => {
          const x = left + i * slot + (slot - barW) / 2;
          const base = PAD.top + innerH;
          const dim = hover !== null && hover !== i ? 0.55 : 1;
          let mark;
          if (d.state === "missing" || d.value === null) {
            mark = (
              <rect x={x} y={PAD.top} width={barW} height={innerH} fill="url(#bar-hatch)" opacity={dim} />
            );
          } else if (d.state === "partial") {
            const top = y(d.value);
            mark = (
              <g opacity={dim}>
                <rect x={x} y={top} width={barW} height={Math.max(base - top, 1)} fill="var(--color-huasco-soft)" />
                <rect
                  x={x}
                  y={top}
                  width={barW}
                  height={Math.max(base - top, 1)}
                  fill="url(#bar-hatch)"
                  stroke="var(--color-copper)"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
              </g>
            );
          } else {
            const top = y(d.value);
            mark = (
              <rect
                x={x}
                y={top}
                width={barW}
                height={Math.max(base - top, 1)}
                rx={barW > 6 ? 2 : 0}
                fill={i === peakIndex ? "var(--color-huasco-deep)" : "var(--color-huasco)"}
                opacity={dim}
              />
            );
          }
          return (
            <g key={d.key}>
              {mark}
              {i % labelEvery === 0 || i === data.length - 1 ? (
                <text
                  x={x + barW / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-ink-secondary font-mono text-[11px]"
                >
                  {d.axisLabel}
                  {d.state === "partial" ? "*" : ""}
                </text>
              ) : null}
              <rect
                x={left + i * slot}
                y={PAD.top}
                width={slot}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
            </g>
          );
        })}

        {peak ? (
          <text
            x={Math.min(Math.max(left + peakIndex * slot + slot / 2, left + 70), WIDTH - 80)}
            y={y(peak.value!) - 9}
            textAnchor="middle"
            className="fill-ink font-mono text-[11px] font-medium"
          >
            Máx. {format(peak.value!, decimals)} {unit} · {peak.axisLabel}
          </text>
        ) : null}
      </svg>

      {active ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table whitespace-nowrap shadow-sm"
          style={{ left: `${Math.min(Math.max(((left + (hover! + 0.5) * slot) / WIDTH) * 100, 15), 85)}%` }}
        >
          <span className="font-medium">{active.label}</span>
          <span className="text-ink-secondary"> · {active.detail}</span>
        </div>
      ) : null}
    </div>
  );
}
