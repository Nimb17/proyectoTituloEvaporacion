// Edge Function: ingest daily DGASAT observations for one station.
//
// POST /functions/v1/ingest-dga
//   headers: x-ingest-secret: <INGEST_SECRET>
//   body:    { "station": "meteo" | "elevation", "from"?: "YYYY-MM-DD", "to"?: "YYYY-MM-DD" }
// Defaults to the last 7 closed days (America/Santiago). Upserts by
// (date, station, variable), so re-running a range is safe (RNF-04).
// Every call is logged in pipeline_runs, including failures.

import { createClient } from "@supabase/supabase-js";
import { authorized, json } from "../_shared/http.ts";
import {
  incompleteDays,
  IngestRequestError,
  parseIngestRequest,
  readStationReport,
  toObservations,
} from "./ingest.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Use POST" });
  if (!authorized(request)) return json(401, { error: "Unauthorized" });

  let ingest;
  try {
    ingest = parseIngestRequest(await request.json().catch(() => ({})), new Date());
  } catch (error) {
    if (error instanceof IngestRequestError) return json(400, { error: error.message });
    throw error;
  }
  const { station, from, to } = ingest;

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const run = await db
    .from("pipeline_runs")
    .insert({ task: station.task, detail: { station: station.dgaCode, from, to } })
    .select("id")
    .single();
  if (run.error) return json(500, { error: `Could not open run: ${run.error.message}` });
  const runId = run.data.id as number;

  const finish = (status: "ok" | "warning" | "failed", records: number, message: string, detail: object) =>
    db
      .from("pipeline_runs")
      .update({
        status,
        records,
        message,
        finished_at: new Date().toISOString(),
        detail: { station: station.dgaCode, from, to, ...detail },
      })
      .eq("id", runId);

  try {
    const stationRow = await db.from("stations").select("id").eq("dga_code", station.dgaCode).single();
    if (stationRow.error) throw new Error(`Station ${station.dgaCode} not registered`);

    const report = await readStationReport(station, from, to);
    const observations = toObservations(
      station,
      stationRow.data.id,
      report.rows,
      runId,
      new Date().toISOString(),
      { from, to },
    );

    if (observations.length > 0) {
      const upsert = await db
        .from("observations")
        .upsert(observations, { onConflict: "date,station_id,variable" });
      if (upsert.error) throw new Error(`Upsert failed: ${upsert.error.message}`);
    }

    const incomplete = incompleteDays(station, observations, from, to);
    const status = incomplete.length === 0 ? "ok" : "warning";
    const message =
      incomplete.length === 0
        ? `${observations.length} valores, ${report.rows.length} días`
        : `${observations.length} valores; ${incomplete.length} día(s) con variables faltantes`;
    await finish(status, observations.length, message, {
      days_returned: report.rows.length,
      incomplete_days: incomplete,
    });
    return json(200, { run_id: runId, status, records: observations.length, incomplete_days: incomplete.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finish("failed", 0, message, {});
    return json(502, { run_id: runId, status: "failed", error: message });
  }
});
