"use client";

import { ArrowLeftRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import type { ViewMode } from "./scene-types";

const SIZES = "(max-width: 1440px) 100vw, 1360px";
const HALF_SIZES = "(max-width: 640px) 100vw, (max-width: 1440px) 50vw, 680px";

type Side = { url: string; label: string };

function Tag({ slot, label, className }: { slot: "a" | "b"; label: string; className: string }) {
  return (
    <span className={`absolute rounded border border-hairline bg-surface/95 px-2 py-1 font-mono text-mono-table ${className}`}>
      <span className={`mr-1.5 inline-block size-2 rounded-full ${slot === "a" ? "bg-copper" : "bg-huasco"}`} />
      {slot === "a" ? "A" : "B"} · {label}
    </span>
  );
}

/** Two scenes in the same frame: swipe divider, side by side, or cross-fade. */
export function ComparisonViewer({ a, b, mode }: { a: Side; b: Side; mode: ViewMode }) {
  if (mode === "side") {
    return (
      <div className="grid grid-cols-1 gap-px bg-hairline sm:grid-cols-2">
        {([["a", a], ["b", b]] as const).map(([slot, side]) => (
          <div key={slot} className="relative aspect-[1240/600] w-full overflow-hidden bg-mist">
            <Image src={side.url} alt={`Escena ${slot.toUpperCase()}, ${side.label}`} fill sizes={HALF_SIZES} className="object-cover" priority />
            <Tag slot={slot} label={side.label} className="top-3 left-3" />
          </div>
        ))}
      </div>
    );
  }
  return mode === "fade" ? <FadeViewer a={a} b={b} /> : <SwipeViewer a={a} b={b} />;
}

function FadeViewer({ a, b }: { a: Side; b: Side }) {
  const [opacity, setOpacity] = useState(50);
  return (
    <div>
      <div className="relative aspect-[1240/600] w-full overflow-hidden bg-mist">
        <Image src={a.url} alt={`Escena A, ${a.label}`} fill sizes={SIZES} className="object-cover" priority />
        <Image
          src={b.url}
          alt={`Escena B, ${b.label}`}
          fill
          sizes={SIZES}
          className="object-cover"
          style={{ opacity: opacity / 100 }}
          priority
        />
        <Tag slot="a" label={a.label} className="top-3 left-3" />
        <Tag slot="b" label={b.label} className="top-3 right-3" />
      </div>
      <label className="flex items-center gap-3 border-t border-hairline px-4 py-3 text-body-sm">
        <span className="font-mono font-semibold text-copper">A</span>
        <input
          type="range"
          min={0}
          max={100}
          value={opacity}
          onChange={(e) => setOpacity(Number(e.target.value))}
          aria-label="Opacidad de la escena B sobre la escena A"
          aria-valuetext={`Escena B al ${opacity} %`}
          className="h-2 min-w-0 flex-1 accent-huasco-deep"
        />
        <span className="font-mono font-semibold text-huasco-deep">B</span>
        <span className="w-24 text-right font-mono text-mono-table text-ink-secondary">B al {opacity} %</span>
      </label>
    </div>
  );
}

/** Draggable divider (mouse, touch, keyboard). */
function SwipeViewer({ a, b }: { a: Side; b: Side }) {
  const [position, setPosition] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  return (
    <div
      ref={box}
      className="relative aspect-[1240/600] w-full cursor-ew-resize touch-none overflow-hidden bg-mist select-none"
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        // Let the range input handle its own pointer interaction.
        if (e.target instanceof HTMLInputElement) return;
        e.preventDefault();
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <Image src={b.url} alt={`Escena B, ${b.label}`} fill sizes={SIZES} className="pointer-events-none object-cover" draggable={false} priority />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <Image src={a.url} alt={`Escena A, ${a.label}`} fill sizes={SIZES} className="pointer-events-none object-cover" draggable={false} priority />
      </div>

      <Tag slot="a" label={a.label} className="top-3 left-3" />
      <Tag slot="b" label={b.label} className="top-3 right-3" />

      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-surface shadow" style={{ left: `${position}%` }}>
        <span className="absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-surface text-huasco-deep shadow">
          <ArrowLeftRight className="size-4" aria-hidden />
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(position)}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Posición del divisor entre la escena A y la escena B"
        className="absolute bottom-3 left-1/2 w-40 -translate-x-1/2 cursor-pointer rounded bg-surface/90 px-2 py-1 accent-huasco-deep opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-huasco-deep"
      />
    </div>
  );
}
