"use client";

import { useMemo, useRef, useState } from "react";
import { formatDateShort, formatNumber } from "@/lib/format";
import { SLOT_STYLE, type SceneLite, type Slot } from "./scene-types";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Weekly timeline: usable weeks are selectable bars, the reservoir level is drawn as context. */
export function TimelineScrubber({
  scenes,
  a,
  b,
  active,
  onSelect,
}: {
  scenes: SceneLite[];
  a: string;
  b: string;
  active: Slot;
  onSelect: (slot: Slot, date: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [hover, setHover] = useState<number | null>(null);
  const n = scenes.length;

  const usableIdx = useMemo(() => scenes.flatMap((s, i) => (s.usable ? [i] : [])), [scenes]);
  const idxA = scenes.findIndex((s) => s.date === a);
  const idxB = scenes.findIndex((s) => s.date === b);
  const activeIdx = active === "a" ? idxA : idxB;

  const level = useMemo(() => {
    const values = scenes.flatMap((s) => (s.elevationM === null ? [] : [s.elevationM]));
    if (values.length === 0) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    // One path segment per run of consecutive weeks with a known level.
    let path = "";
    let open = false;
    scenes.forEach((s, i) => {
      if (s.elevationM === null) {
        open = false;
        return;
      }
      const y = 90 - ((s.elevationM - min) / span) * 80;
      path += `${open ? "L" : "M"}${i + 0.5} ${y.toFixed(1)} `;
      open = true;
    });
    return { min, max, path };
  }, [scenes]);

  const ticks = useMemo(() => {
    const starts = scenes.flatMap((s, i) => {
      const month = Number(s.date.slice(5, 7));
      const prev = i > 0 ? Number(scenes[i - 1].date.slice(5, 7)) : 0;
      return month === prev ? [] : [{ i, month, year: s.date.slice(2, 4) }];
    });
    // Drop a month start that sits too close to the next one (e.g. a series
    // beginning on 29 Oct) so labels never overlap; the year goes on the first kept tick.
    const kept = starts.filter((t, k) => k === starts.length - 1 || starts[k + 1].i - t.i >= 3);
    return kept.map((t, k) => ({
      i: t.i,
      label: k === 0 || t.month === 1 ? `${MONTHS[t.month - 1]} ${t.year}` : MONTHS[t.month - 1],
      minor: t.month % 3 !== 1,
    }));
  }, [scenes]);

  const indexAt = (clientX: number) => {
    const rect = strip.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * n)));
  };

  const move = (to: number | undefined) => {
    if (to !== undefined) onSelect(active, scenes[to].date);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (usableIdx.length === 0) return;
    const pos = usableIdx.indexOf(activeIdx);
    const at = (p: number) => usableIdx[Math.min(usableIdx.length - 1, Math.max(0, p))];
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") move(at(pos <= 0 ? 0 : pos - 1));
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") move(at(pos + 1));
    else if (e.key === "Home") move(usableIdx[0]);
    else if (e.key === "End") move(usableIdx[usableIdx.length - 1]);
    else return;
    e.preventDefault();
  };

  const pct = (i: number) => ((i + 0.5) / n) * 100;
  const hovered = hover === null ? null : scenes[hover];

  const flag = (slot: Slot, i: number) =>
    i < 0 ? null : (
      <span
        key={slot}
        className={`absolute top-0 flex -translate-x-1/2 flex-col items-center ${active === slot ? "z-10" : ""}`}
        style={{ left: `${pct(i)}%` }}
      >
        <span
          className={`rounded px-1.5 font-mono text-[10px] leading-4 font-semibold text-white ${SLOT_STYLE[slot].bg} ${
            active === slot ? "ring-2 ring-ink/40" : ""
          }`}
        >
          {SLOT_STYLE[slot].label}
        </span>
        <span className={`h-1.5 w-px ${SLOT_STYLE[slot].bg}`} />
      </span>
    );

  return (
    <div className="select-none">
      <div className="relative h-6" aria-hidden>
        {flag("a", idxA)}
        {flag("b", idxB)}
      </div>

      <div
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label={`Línea de tiempo semanal. Moviendo la escena ${SLOT_STYLE[active].label}`}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={Math.max(1, usableIdx.length)}
        aria-valuenow={Math.max(1, usableIdx.indexOf(activeIdx) + 1)}
        aria-valuetext={`Escena ${SLOT_STYLE[active].label}: ${formatDateShort(scenes[activeIdx]?.date ?? scenes[0].date)}`}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          const i = indexAt(e.clientX);
          if (i === null || !scenes[i].usable) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onSelect(active, scenes[i].date);
        }}
        onPointerMove={(e) => {
          const i = indexAt(e.clientX);
          setHover(i);
          if (dragging.current && i !== null && scenes[i].usable) onSelect(active, scenes[i].date);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onPointerLeave={() => setHover(null)}
        className="relative h-20 cursor-pointer touch-pan-y rounded border border-hairline bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-huasco-deep"
      >
        <div className="absolute inset-0 flex gap-px p-px">
          {scenes.map((s, i) => (
            <div
              key={s.date}
              title={s.usable ? undefined : `${formatDateShort(s.date)} · ${s.reason ?? "Sin escena apta"}`}
              className={`min-w-0 flex-1 ${
                s.usable
                  ? `border-b-2 border-huasco ${hover === i ? "bg-huasco/25" : "bg-huasco-tint"}`
                  : "cursor-not-allowed bg-hatch"
              }`}
            />
          ))}
        </div>

        {level ? (
          <svg
            viewBox={`0 0 ${n} 100`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 size-full text-ink"
            aria-hidden
          >
            <path
              d={level.path}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              opacity={0.7}
            />
          </svg>
        ) : null}
        {level ? (
          <>
            <span className="pointer-events-none absolute top-0.5 left-1 rounded bg-surface/80 px-1 font-mono text-[10px] text-ink-secondary">
              cota máx. {formatNumber(level.max, 2)} m
            </span>
            <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-surface/80 px-1 font-mono text-[10px] text-ink-secondary">
              mín. {formatNumber(level.min, 2)} m
            </span>
          </>
        ) : null}

        {(["a", "b"] as const).map((slot) => {
          const i = slot === "a" ? idxA : idxB;
          return i < 0 ? null : (
            <span
              key={slot}
              className={`pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 ${SLOT_STYLE[slot].bg}`}
              style={{ left: `${pct(i)}%` }}
              aria-hidden
            />
          );
        })}

        {hovered && hover !== null ? (
          <div
            className="pointer-events-none absolute bottom-full z-20 mb-1 rounded border border-hairline bg-surface px-2 py-1 font-mono text-mono-table whitespace-nowrap shadow"
            style={{
              left: `${pct(hover)}%`,
              transform: `translateX(${hover < n * 0.15 ? "-10%" : hover > n * 0.85 ? "-90%" : "-50%"})`,
            }}
          >
            <div className="font-semibold">{formatDateShort(hovered.date)}</div>
            <div className="text-ink-secondary">
              {hovered.usable ? "" : `${hovered.reason ?? "Sin escena apta"} · `}Nub. {formatNumber(hovered.cloudPct, 0)} %
              · cota {hovered.elevationM === null ? "—" : `${formatNumber(hovered.elevationM, 2)} m`}
            </div>
          </div>
        ) : null}
      </div>

      <div className="relative mt-1 h-4 font-mono text-[10px] text-ink-secondary" aria-hidden>
        {ticks.map((t) => (
          <span
            key={t.i}
            className={`absolute top-0 border-l border-hairline pl-1 ${t.minor ? "hidden sm:block" : ""}`}
            style={{ left: `${(t.i / n) * 100}%` }}
          >
            {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}
