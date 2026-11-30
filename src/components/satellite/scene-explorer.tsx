"use client";

import { ArrowLeftRight, SplitSquareHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { addDays, formatDateShort, formatNumber } from "@/lib/format";
import { Filmstrip } from "./filmstrip";
import { SLOT_STYLE, type SceneLite, type Slot, type ViewMode } from "./scene-types";
import { ComparisonViewer } from "./split-viewer";
import { TimelineScrubber } from "./timeline-scrubber";

const SATELLITE_NAME: Record<string, string> = { S2A: "Sentinel-2A", S2B: "Sentinel-2B", S2C: "Sentinel-2C" };

const MODES: { value: ViewMode; label: string }[] = [
  { value: "swipe", label: "Deslizar" },
  { value: "side", label: "Lado a lado" },
  { value: "fade", label: "Fundido" },
];

const SEGMENT = "inline-flex h-9 items-center rounded border border-hairline p-0.5";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-huasco-deep";

/** Usable scene whose date is closest to the target, ignoring `exclude`. */
function closest(usable: SceneLite[], target: string, exclude: string): SceneLite | undefined {
  const t = Date.parse(target);
  return usable
    .filter((s) => s.date !== exclude)
    .reduce<SceneLite | undefined>(
      (best, s) => (!best || Math.abs(Date.parse(s.date) - t) < Math.abs(Date.parse(best.date) - t) ? s : best),
      undefined,
    );
}

export function SceneExplorer({
  scenes,
  initialA,
  initialB,
}: {
  scenes: SceneLite[];
  initialA: string;
  initialB: string;
}) {
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const [active, setActive] = useState<Slot>("b");
  const [mode, setMode] = useState<ViewMode>("swipe");
  const [onlyUsable, setOnlyUsable] = useState(true);

  const byDate = useMemo(() => new Map(scenes.map((s) => [s.date, s])), [scenes]);
  const usable = useMemo(() => scenes.filter((s) => s.usable), [scenes]);
  const sceneA = byDate.get(a)!;
  const sceneB = byDate.get(b)!;

  // Keep the URL shareable without a server round-trip.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("a", a);
    url.searchParams.set("b", b);
    window.history.replaceState(window.history.state, "", url);
  }, [a, b]);

  const select = (slot: Slot, date: string) => (slot === "a" ? setA(date) : setB(date));

  const presets = useMemo(() => {
    const list: { label: string; a: string; b: string }[] = [];
    const last = usable.at(-1);
    const first = usable[0];
    if (last) {
      const prior = closest(usable, addDays(last.date, -365), last.date);
      if (prior) list.push({ label: "Última vs hace 1 año", a: prior.date, b: last.date });
    }
    if (first && last && first.date !== last.date) list.push({ label: "Primera vs última", a: first.date, b: last.date });
    const withLevel = usable.filter((s) => s.elevationM !== null);
    if (withLevel.length >= 2) {
      const lo = withLevel.reduce((m, s) => (s.elevationM! < m.elevationM! ? s : m));
      const hi = withLevel.reduce((m, s) => (s.elevationM! > m.elevationM! ? s : m));
      if (lo.date !== hi.date) list.push({ label: "Cota mínima vs máxima", a: lo.date, b: hi.date });
    }
    return list;
  }, [usable]);

  const deltaArea =
    sceneA.areaM2 !== null && sceneB.areaM2 !== null ? sceneB.areaM2 - sceneA.areaM2 : null;
  const deltaElevation =
    sceneA.elevationM !== null && sceneB.elevationM !== null ? sceneB.elevationM - sceneA.elevationM : null;
  const usableCount = usable.length;

  return (
    <>
      <section className="overflow-hidden rounded-card border border-hairline bg-surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 pb-2">
          <h2 className="flex items-center gap-2 text-headline-sm font-semibold">
            <SplitSquareHorizontal className="size-5 text-huasco" aria-hidden /> Comparación multitemporal
          </h2>
          <span className="font-mono text-mono-table text-ink-secondary">
            Color verdadero B04-B03-B02 · 10 m · UTM 19S
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span id="slot-label" className="w-full text-body-sm text-ink-secondary sm:w-auto">
              Seleccionando:
            </span>
            <div role="group" aria-labelledby="slot-label" className={SEGMENT}>
              {(["a", "b"] as const).map((slot) => {
                const pressed = active === slot;
                const scene = slot === "a" ? sceneA : sceneB;
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setActive(slot)}
                    className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[3px] px-2.5 text-body-sm transition-colors ${FOCUS} ${
                      pressed ? `${SLOT_STYLE[slot].bg} font-semibold text-white` : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    <span
                      className={`inline-block size-2 rounded-full ${pressed ? "bg-white" : SLOT_STYLE[slot].dot}`}
                      aria-hidden
                    />
                    {SLOT_STYLE[slot].label}
                    <span className="font-mono text-mono-table">{formatDateShort(scene.date)}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setA(b);
                setB(a);
              }}
              aria-label="Intercambiar A y B"
              title="Intercambiar A y B"
              className={`inline-flex size-9 items-center justify-center rounded border border-hairline hover:bg-mist ${FOCUS}`}
            >
              <ArrowLeftRight className="size-4 text-ink-secondary" aria-hidden />
            </button>
          </div>

          <div role="group" aria-label="Modo de comparación" className={SEGMENT}>
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={mode === m.value}
                onClick={() => setMode(m.value)}
                className={`h-full rounded-[3px] px-3 text-body-sm transition-colors ${FOCUS} ${
                  mode === m.value ? "bg-huasco-deep font-semibold text-white" : "text-ink-secondary hover:text-ink"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {presets.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
            <span className="text-body-sm text-ink-secondary">Atajos:</span>
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setA(p.a);
                  setB(p.b);
                }}
                className={`h-8 rounded-full border border-hairline px-3 text-body-sm hover:bg-mist ${FOCUS}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        ) : null}

        <ComparisonViewer
          mode={mode}
          a={{ url: sceneA.imageUrl!, label: formatDateShort(sceneA.date) }}
          b={{ url: sceneB.imageUrl!, label: formatDateShort(sceneB.date) }}
        />

        <div className="grid grid-cols-1 border-t border-hairline md:grid-cols-[1fr_auto_1fr]">
          <SceneFacts tag="Escena A" scene={sceneA} />
          <div className="flex flex-col items-center justify-center gap-1 border-y border-hairline bg-mist px-6 py-4 text-center md:border-x md:border-y-0">
            <span className="label-caps">Variación neta</span>
            <span className="font-mono text-body-md font-medium">
              {deltaArea === null
                ? "—"
                : `${deltaArea >= 0 ? "+" : "−"}${formatNumber(Math.abs(deltaArea) / 1e6, 2)} km²`}
            </span>
            <span className="font-mono text-mono-table text-ink-secondary">
              {deltaArea === null || !sceneA.areaM2
                ? ""
                : `(${deltaArea >= 0 ? "+" : "−"}${formatNumber((100 * Math.abs(deltaArea)) / sceneA.areaM2, 1)} %) · `}
              cota{" "}
              {deltaElevation === null
                ? "—"
                : `${deltaElevation >= 0 ? "+" : "−"}${formatNumber(Math.abs(deltaElevation), 2)} m`}
            </span>
          </div>
          <SceneFacts tag="Escena B" scene={sceneB} />
        </div>
      </section>

      <section className="rounded-card border border-hairline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-headline-md font-semibold">Historial de adquisiciones semanales</h2>
            <p className="mt-1 text-body-sm text-ink-secondary">
              Pasadas de Sentinel-2A/2B/2C sobre el embalse (revisita nominal de 5 días). Elige primero A o B arriba y
              luego haz clic en la línea de tiempo o en una escena; con la línea enfocada usa las flechas, Inicio y Fin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-mono-table text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] bg-huasco" /> Apta ({usableCount})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] border border-ink-hatch bg-hatch" /> Sin escena apta (
              {scenes.length - usableCount})
            </span>
          </div>
        </div>

        <div className="mt-4">
          <TimelineScrubber scenes={scenes} a={a} b={b} active={active} onSelect={select} />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4">
          <h3 className="label-caps">Escenas</h3>
          <label className="inline-flex items-center gap-2 text-body-sm">
            <input
              type="checkbox"
              checked={onlyUsable}
              onChange={(e) => setOnlyUsable(e.target.checked)}
              className="size-4 accent-huasco-deep"
            />
            Solo aptas
          </label>
        </div>
        <Filmstrip scenes={scenes} a={a} b={b} active={active} onlyUsable={onlyUsable} onSelect={select} />
      </section>
    </>
  );
}

function SceneFacts({ tag, scene }: { tag: string; scene: SceneLite }) {
  return (
    <div className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="label-caps">
          {tag} · {formatDateShort(scene.date)}
        </span>
        <span className="font-mono text-mono-table text-ink-secondary">
          MSI {SATELLITE_NAME[scene.satellite] ?? scene.satellite}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        <Fact label="Nubosidad sobre el embalse" value={formatNumber(scene.cloudPct, 1)} unit="%" />
        <Fact label="Cota del día (DGA)" value={formatNumber(scene.elevationM, 2)} unit="m s.n.m." />
        <Fact
          label="Superficie A(H)"
          value={formatNumber(scene.areaM2 === null ? null : scene.areaM2 / 1e6, 2)}
          unit="km²"
        />
        <Fact label="Ángulo cenital solar" value={formatNumber(scene.sunZenithDeg, 1)} unit="°" />
      </dl>
    </div>
  );
}

function Fact({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <dt className="text-body-sm text-ink-secondary">{label}</dt>
      <dd className="font-mono text-body-lg font-medium">
        {value} <span className="text-body-sm font-normal text-ink-secondary">{unit}</span>
      </dd>
    </div>
  );
}
