import { type NextRequest } from "next/server";
import { getDailySeries } from "@/lib/data/evaporation";
import { addDays, isIsoDate } from "@/lib/format";

// RF-12: CSV of the consulted range with dates, units, quality and model version.
// GET /api/exportar?desde=YYYY-MM-DD&hasta=YYYY-MM-DD (max 1100 days)

const MAX_DAYS = 1100;

const COLUMNS: [string, (d: Awaited<ReturnType<typeof getDailySeries>>[number]) => unknown][] = [
  ["fecha", (d) => d.date],
  ["estado", (d) => (d.status === "evaluated" ? "evaluado" : "no_evaluable")],
  ["motivo", (d) => d.reason],
  ["evaporacion_mm_dia", (d) => d.evaporationMm],
  ["superficie_m2", (d) => d.areaM2],
  ["volumen_m3_dia", (d) => d.volumeM3],
  ["cota_m", (d) => d.elevationM],
  ["radiacion_neta_mj_m2_dia", (d) => d.netRadiationMj],
  ["radiacion_solar_w_m2", (d) => d.solarRadiationWm2],
  ["temp_min_c", (d) => d.airTempMin],
  ["temp_max_c", (d) => d.airTempMax],
  ["temp_media_c", (d) => d.airTempMean],
  ["humedad_min_pct", (d) => d.humidityMin],
  ["humedad_max_pct", (d) => d.humidityMax],
  ["presion_mb", (d) => d.pressureMb],
  ["version_modelo", (d) => d.modelVersion],
];

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(request: NextRequest) {
  const desde = request.nextUrl.searchParams.get("desde");
  const hasta = request.nextUrl.searchParams.get("hasta");
  if (!isIsoDate(desde) || !isIsoDate(hasta) || desde > hasta || addDays(desde, MAX_DAYS - 1) < hasta) {
    return Response.json(
      { error: `Use desde y hasta en formato AAAA-MM-DD, con un máximo de ${MAX_DAYS} días.` },
      { status: 400 },
    );
  }

  const series = await getDailySeries(desde, hasta);
  const lines = [
    COLUMNS.map(([name]) => name).join(","),
    ...series.map((day) => COLUMNS.map(([, get]) => csvCell(get(day))).join(",")),
  ];
  return new Response(`﻿${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="evaporacion-santa-juana_${desde}_${hasta}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
