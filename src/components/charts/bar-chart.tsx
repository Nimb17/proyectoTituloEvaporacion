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

/** Bar with a 4px rounded data end and a square foot on the baseline. */
function barPath(x: number, top: number, width: number, base: number): string {
  const r = Math.min(4, width / 2, Math.max(base - top, 0));
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
}

/**
 * Single-series bars on one axis.
 *   ok      -> solid teal
 *   partial -> outlined, hatched: a sum of evaluated days below 90 % coverage
 *   missing -> full-height hatch: no data, never drawn as zero
 * With `highlightKey`, that bar carries the accent and the rest step back
 * (emphasis); `reference` draws one solid hairline, e.g. the period mean.
 */
export function BarChart({
  data,
  unit,
  decimals = 1,
  axisDecimals = decimals,
  ariaLabel,
  highlightKey,
  reference,
}: {
  data: BarDatum[];
  unit: string;
  decimals?: number;
  axisDecimals?: number;
  ariaLabel: string;
  highlightKey?: string;
  /** Unlabelled on purpose: the caption names it and the card footer gives its value. */
  reference?: { value: number; label: string } | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.filter((d) => d.state !== "missing" && d.value !== null).map((d) => d.value!);
  const { max, ticks } = niceScale(Math.max(0, ...values));
  const tickLabels = ticks.map((t) => format(t, axisDecimals));
  const left = 14 + 7 * Math.max(...tickLabels.map((l) => l.length));
  const innerW = WIDTH - left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(data.length, 1);
  // Thin marks: dense series keep a 1px gap, sparse ones leave ~40 % of the slot as air.
  const barW = data.length > 60 ? Math.max(1, slot - 1) : Math.min(Math.max(slot * 0.6, 2), 28);
  const y = (v: number) => PAD.top + innerH - (Math.max(v, 0) / max) * innerH;
  const okValues = data.filter((d) => d.state === "ok" && d.value !== null);
  const peak = okValues.length ? okValues.reduce((a, b) => (b.value! > a.value! ? b : a)) : null;
  const peakIndex = peak ? data.indexOf(peak) : -1;
  const highlightIndex = highlightKey ? data.findIndex((d) => d.key === highlightKey) : -1;
  const highlight = highlightIndex >= 0 && data[highlightIndex].state === "ok" ? data[highlightIndex] : null;
  // In emphasis mode the peak keeps only its label, and drops it when it would crowd the highlight's.
  const showPeakLabel = peak !== null && (!highlight || Math.abs(peakIndex - highlightIndex) * slot > 150);
  const barFill = (i: number) =>
    highlightKey
      ? i === highlightIndex
        ? "var(--color-huasco-deep)"
        : "var(--color-huasco-mid)"
      : i === peakIndex
        ? "var(--color-huasco-deep)"
        : "var(--color-huasco)";
  const labelX = (i: number, halfWidth: number) =>
    Math.min(Math.max(left + i * slot + slot / 2, left + halfWidth), WIDTH - PAD.right - halfWidth);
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
            mark = <path d={barPath(x, Math.min(y(d.value), base - 1), barW, base)} fill={barFill(i)} opacity={dim} />;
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

        {reference ? (
          <g className="pointer-events-none">
            <line
              x1={left}
              x2={WIDTH - PAD.right}
              y1={y(reference.value)}
              y2={y(reference.value)}
              stroke="var(--color-ink)"
              strokeOpacity="0.7"
              strokeWidth="1"
            />
            <title>{reference.label}</title>
          </g>
        ) : null}

        {showPeakLabel ? (
          <text
            x={labelX(peakIndex, 70)}
            y={y(peak!.value!) - 9}
            textAnchor="middle"
            className="fill-ink-secondary font-mono text-[11px]"
            stroke="var(--color-surface)"
            strokeWidth="4"
            paintOrder="stroke"
          >
            Máx. {format(peak!.value!, decimals)} {unit} · {peak!.axisLabel}
          </text>
        ) : null}

        {highlight ? (
          <text
            x={labelX(highlightIndex, 34)}
            y={y(highlight.value!) - 9}
            textAnchor="middle"
            className="fill-ink font-mono text-[12px] font-semibold"
            stroke="var(--color-surface)"
            strokeWidth="4"
            paintOrder="stroke"
          >
            {format(highlight.value!, decimals)} {unit}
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
