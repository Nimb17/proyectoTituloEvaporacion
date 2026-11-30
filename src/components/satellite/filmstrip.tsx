"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef } from "react";
import { formatDateShort, formatNumber } from "@/lib/format";
import { SLOT_STYLE, type SceneLite, type Slot } from "./scene-types";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Horizontal scroll-snap row of weekly thumbnails, newest first. */
export function Filmstrip({
  scenes,
  a,
  b,
  active,
  onlyUsable,
  onSelect,
}: {
  scenes: SceneLite[];
  a: string;
  b: string;
  active: Slot;
  onlyUsable: boolean;
  onSelect: (slot: Slot, date: string) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const cards = useRef(new Map<string, HTMLLIElement>());
  const activeDate = useRef(active === "a" ? a : b);
  const mounted = useRef(false);
  const items = useMemo(() => [...scenes].reverse().filter((s) => !onlyUsable || s.usable), [scenes, onlyUsable]);

  useEffect(() => {
    activeDate.current = active === "a" ? a : b;
  });

  // Bring the card of the slot being edited into view whenever A or B changes.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const container = list.current;
    const card = cards.current.get(activeDate.current);
    if (!container || !card) return;
    container.scrollTo({
      left: card.offsetLeft - (container.clientWidth - card.clientWidth) / 2,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }, [a, b]);

  const scrollBy = (dir: -1 | 1) =>
    list.current?.scrollBy({ left: dir * list.current.clientWidth * 0.8, behavior: reducedMotion() ? "auto" : "smooth" });

  const arrow = (dir: -1 | 1) => (
    <button
      type="button"
      onClick={() => scrollBy(dir)}
      aria-label={dir < 0 ? "Desplazar hacia escenas más recientes" : "Desplazar hacia escenas más antiguas"}
      className="absolute top-1/2 z-10 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-surface shadow hover:bg-mist md:flex"
      style={dir < 0 ? { left: -12 } : { right: -12 }}
    >
      {dir < 0 ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
    </button>
  );

  return (
    <div className="relative">
      {arrow(-1)}
      <ul
        ref={list}
        className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pt-3 pb-3"
        aria-label="Escenas semanales, de la más reciente a la más antigua"
      >
        {items.map((scene) => {
          const slot: Slot | null = scene.date === b ? "b" : scene.date === a ? "a" : null;
          const body = (
            <>
              <div className="flex items-baseline justify-between gap-2 font-mono text-mono-table">
                <span className="font-medium">{scene.weekLabel}</span>
                <span className="text-ink-secondary">{formatDateShort(scene.date).slice(0, 6)}</span>
              </div>
              <div className="relative mt-2 aspect-[1240/600] overflow-hidden rounded-[3px] bg-mist">
                {scene.imageUrl ? (
                  <Image src={scene.imageUrl} alt="" fill sizes="176px" className="object-cover" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center border border-dashed border-ink-hatch bg-hatch text-center">
                    <span className="rounded bg-surface px-1.5 font-mono text-[11px]">Sin escena apta</span>
                  </div>
                )}
              </div>
              <div className="mt-2 flex justify-between font-mono text-[11px] text-ink-secondary">
                <span>Nub. {formatNumber(scene.cloudPct, scene.cloudPct !== null && scene.cloudPct < 10 ? 1 : 0)} %</span>
                <span>{scene.elevationM === null ? "—" : `${formatNumber(scene.elevationM, 2)} m`}</span>
              </div>
            </>
          );
          return (
            <li
              key={scene.date}
              ref={(el) => {
                if (el) cards.current.set(scene.date, el);
                else cards.current.delete(scene.date);
              }}
              className={`relative w-44 shrink-0 snap-center rounded border bg-surface ${
                slot ? SLOT_STYLE[slot].ring : "border-hairline"
              }`}
            >
              {slot ? (
                <span
                  className={`absolute -top-2 right-2 z-10 rounded px-1.5 font-mono text-[10px] font-semibold text-white ${SLOT_STYLE[slot].bg}`}
                >
                  {SLOT_STYLE[slot].label}
                </span>
              ) : null}
              {scene.usable ? (
                <button
                  type="button"
                  onClick={() => onSelect(active, scene.date)}
                  aria-label={`Usar la escena del ${formatDateShort(scene.date)} como ${SLOT_STYLE[active].label}`}
                  aria-pressed={slot !== null}
                  className="block w-full rounded p-2 text-left hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-huasco-deep"
                >
                  {body}
                </button>
              ) : (
                <div className="p-2" title={scene.reason ?? undefined}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {arrow(1)}
    </div>
  );
}
