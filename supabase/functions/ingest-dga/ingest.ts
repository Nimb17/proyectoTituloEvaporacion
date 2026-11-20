import { addDays, daysBetweenInclusive, eachDay, isIsoDate, lastClosedDay } from "../_shared/dates.ts";
import {
  type DailyRow,
  fetchDailyReport,
  listParameters,
  MAX_RANGE_DAYS,
  openSession,
  type ParameterToken,
} from "./dgasat.ts";
import { type StationSpec, STATIONS } from "./stations.ts";

/** Days re-read on every scheduled run, because DGA revises provisional values. */
export const DEFAULT_LOOKBACK_DAYS = 7;

export type IngestRequest = { station: StationSpec; from: string; to: string };
export type ObservationRow = {
  date: string;
  station_id: number;
  variable: string;
  value: number;
  unit: string;
  source: string;
  fetched_at: string;
  run_id: number;
};

export class IngestRequestError extends Error {}

export function parseIngestRequest(body: unknown, now: Date): IngestRequest {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const station = STATIONS[input.station as StationSpec["key"]];
  if (!station) throw new IngestRequestError('station must be "meteo" or "elevation"');

  const latest = lastClosedDay(now);
  const to = input.to === undefined ? latest : input.to;
  if (!isIsoDate(to)) throw new IngestRequestError("to must be YYYY-MM-DD");
  if (to > latest) throw new IngestRequestError(`to must be a closed day (<= ${latest})`);

  const from = input.from === undefined ? addDays(to, -(DEFAULT_LOOKBACK_DAYS - 1)) : input.from;
  if (!isIsoDate(from) || from > to) throw new IngestRequestError("from must be YYYY-MM-DD and <= to");
  if (daysBetweenInclusive(from, to) > MAX_RANGE_DAYS) {
    throw new IngestRequestError(`range must be at most ${MAX_RANGE_DAYS} days`);
  }
  return { station, from, to };
}

/** Picks the station's parameters from the DGASAT list and checks their units. */
export function selectParameters(spec: StationSpec, available: ParameterToken[]): ParameterToken[] {
  return spec.parameters.map((parameter) => {
    const token = available.find((t) => t.id === parameter.id);
    if (!token) throw new Error(`DGASAT no longer lists parameter ${parameter.id} for ${spec.dgaCode}`);
    if (token.unit !== parameter.sourceUnit) {
      throw new Error(
        `Unexpected unit for parameter ${parameter.id} (${token.name}): "${token.unit}", expected "${parameter.sourceUnit}"`,
      );
    }
    return token;
  });
}

/** Turns report rows into observation rows. Missing values produce no row. */
export function toObservations(
  spec: StationSpec,
  stationId: number,
  rows: DailyRow[],
  runId: number,
  fetchedAt: string,
  window: { from: string; to: string },
): ObservationRow[] {
  const observations: ObservationRow[] = [];
  for (const row of rows) {
    if (row.date < window.from || row.date > window.to) continue;
    for (const parameter of spec.parameters) {
      const values = row.values.get(parameter.id);
      for (const output of parameter.outputs) {
        const value = values?.[output.statistic];
        if (value === null || value === undefined) continue;
        observations.push({
          date: row.date,
          station_id: stationId,
          variable: output.variable,
          value,
          unit: output.unit,
          source: "DGA",
          fetched_at: fetchedAt,
          run_id: runId,
        });
      }
    }
  }
  return observations;
}

/** Days in the window where at least one expected variable is missing. */
export function incompleteDays(spec: StationSpec, observations: ObservationRow[], from: string, to: string) {
  const expected = spec.parameters.flatMap((p) => p.outputs.map((o) => o.variable));
  const present = new Set(observations.map((o) => `${o.date}|${o.variable}`));
  return eachDay(from, to)
    .map((date) => ({ date, missing: expected.filter((v) => !present.has(`${date}|${v}`)) }))
    .filter((day) => day.missing.length > 0);
}

export async function readStationReport(spec: StationSpec, from: string, to: string) {
  const cookie = await openSession();
  const available = await listParameters(cookie, spec.dgaCode, from, to);
  const parameters = selectParameters(spec, available);
  return fetchDailyReport(cookie, spec.dgaCode, parameters, from, to);
}
