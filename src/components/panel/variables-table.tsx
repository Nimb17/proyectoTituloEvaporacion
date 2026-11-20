import type { DailyPoint, ModelVersion } from "@/lib/data/evaporation";
import { formatDateShort, formatNumber } from "@/lib/format";
import { type BadgeTone, StatusBadge } from "../status-badge";

type Row = {
  name: React.ReactNode;
  value: string;
  unit: string;
  source: string;
  tone: BadgeTone;
};

const measured = (value: number | null): BadgeTone => (value === null ? "no_evaluable" : "medido");

export function VariablesTable({ day, model }: { day: DailyPoint; model: ModelVersion }) {
  const range = (min: number | null, max: number | null, decimals: number) =>
    min === null || max === null ? "" : ` (${formatNumber(min, decimals)}–${formatNumber(max, decimals)})`;

  const rows: Row[] = [
    {
      name: <>Radiación solar (R<sub>s</sub>)</>,
      value: formatNumber(day.solarRadiationWm2, 1),
      unit: "W/m²",
      source: "DGA 03820004-6",
      tone: measured(day.solarRadiationWm2),
    },
    {
      name: <>Radiación neta (R<sub>n</sub>)</>,
      value: formatNumber(day.netRadiationMj, 2),
      unit: "MJ/m²/día",
      source: "FAO-56",
      tone: day.netRadiationMj === null ? "no_evaluable" : "calculado",
    },
    {
      name: <>Temperatura media (T)<span className="text-ink-secondary">{range(day.airTempMin, day.airTempMax, 1)}</span></>,
      value: formatNumber(day.airTempMean, 1),
      unit: "°C",
      source: "DGA 03820004-6",
      tone: measured(day.airTempMean),
    },
    {
      name: <>Humedad relativa mín–máx</>,
      value:
        day.humidityMin === null || day.humidityMax === null
          ? "—"
          : `${formatNumber(day.humidityMin)}–${formatNumber(day.humidityMax)}`,
      unit: "%",
      source: "DGA 03820004-6",
      tone: measured(day.humidityMin ?? day.humidityMax),
    },
    {
      name: <>Presión atmosférica (P)</>,
      value: formatNumber(day.pressureMb === null ? null : day.pressureMb / 10, 1),
      unit: "kPa",
      source: "DGA 03820004-6",
      tone: measured(day.pressureMb),
    },
    {
      name: <>Flujo de calor (G)</>,
      value: formatNumber(model.soilHeatFluxMj, 1),
      unit: "MJ/m²/día",
      source: "Supuesto del modelo",
      tone: "fijo",
    },
    {
      name: <>Coeficiente α Priestley-Taylor</>,
      value: formatNumber(model.alpha, 2),
      unit: "adim.",
      source: `Modelo ${model.id}`,
      tone: "fijo",
    },
  ];

  return (
    <section className="rounded-card border border-hairline bg-surface p-6">
      <h2 className="text-headline-md font-semibold">Variables del día</h2>
      <p className="mt-1 text-body-sm text-ink-secondary">
        Insumos del balance de energía y meteorología ({formatDateShort(day.date)})
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[460px] text-left">
          <thead>
            <tr className="border-b border-hairline">
              <th className="label-caps py-2 font-semibold">Variable</th>
              <th className="label-caps py-2 text-right font-semibold">Valor</th>
              <th className="label-caps py-2 pl-2 font-semibold">Unidad</th>
              <th className="label-caps py-2 font-semibold">Fuente</th>
              <th className="label-caps py-2 text-right font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-hairline last:border-0">
                <td className="py-2.5 text-body-sm">{row.name}</td>
                <td className="py-2.5 text-right font-mono text-body-sm">{row.value}</td>
                <td className="py-2.5 pl-2 font-mono text-mono-table text-ink-secondary">{row.unit}</td>
                <td className="py-2.5 text-body-sm text-ink-secondary">{row.source}</td>
                <td className="py-2.5 text-right">
                  <StatusBadge tone={row.tone} label={row.tone === "no_evaluable" ? "Sin dato" : undefined} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
