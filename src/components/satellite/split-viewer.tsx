"use client";

import { ArrowLeftRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

/** Two scenes over the same frame with a draggable divider (mouse, touch, keyboard). */
export function SplitViewer({
  left,
  right,
  leftLabel,
  rightLabel,
}: {
  left: string;
  right: string;
  leftLabel: string;
  rightLabel: string;
}) {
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
        e.preventDefault();
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <Image src={right} alt={rightLabel} fill sizes="(max-width: 1440px) 100vw, 1360px" className="pointer-events-none object-cover" draggable={false} priority />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        <Image src={left} alt={leftLabel} fill sizes="(max-width: 1440px) 100vw, 1360px" className="pointer-events-none object-cover" draggable={false} priority />
      </div>

      <span className="absolute top-3 left-3 rounded border border-hairline bg-surface/95 px-2 py-1 font-mono text-mono-table">
        <span className="mr-1.5 inline-block size-2 rounded-full bg-copper" />
        A · {leftLabel}
      </span>
      <span className="absolute top-3 right-3 rounded border border-hairline bg-surface/95 px-2 py-1 font-mono text-mono-table">
        <span className="mr-1.5 inline-block size-2 rounded-full bg-huasco" />
        B · {rightLabel}
      </span>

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
        className="absolute bottom-3 left-1/2 w-40 -translate-x-1/2 accent-huasco-deep opacity-0 focus:opacity-100"
      />
    </div>
  );
}
