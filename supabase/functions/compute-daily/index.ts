// Edge Function: compute daily Priestley-Taylor evaporation and volume.
//
// POST /functions/v1/compute-daily
//   headers: x-ingest-secret: <INGEST_SECRET>
//   body:    { "from"?: "YYYY-MM-DD", "to"?: "YYYY-MM-DD" }
// Defaults to the last 7 closed days. Writes one daily_estimates row per day
// for the current model (upsert by date + model), so it can be re-run safely.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authorized, json } from "../_shared/http.ts";
import type { CurveNode } from "./area-curve.ts";
import { ComputeRequestError, computeRange, type Model, type ObservationValue, parseComputeRequest } from "./compute.ts";

const PAGE_SIZE = 1000;

async function readModel(db: SupabaseClient): Promise<Model> {
  const { data, error } = await db.from("model_versions").select("*").eq("is_current", true).single();
  if (error) throw new Error(`No current model: ${error.message}`);
  return {
    id: data.id,
    alpha: Number(data.alpha),
    waterAlbedo: Number(data.water_albedo),
    soilHeatFluxMj: Number(data.soil_heat_flux_mj),
    latentHeatMjKg: Number(data.latent_heat_mj_kg),
    latitudeDeg: Number(data.latitude_deg),
    siteAltitudeM: Number(data.site_altitude_m),
    cloudinessFloor: Boolean(data.cloudiness_floor),
    areaCurveVersion: data.area_curve_version,
    minElevationM: Number(data.min_elevation_m),
    maxElevationM: Number(data.max_elevation_m),
  };
}

async function readCurve(db: SupabaseClient, version: string): Promise<CurveNode[]> {
  const { data, error } = await db
    .from("area_curve")
    .select("elevation_m, area_m2")
    .eq("version", version)
    .order("elevation_m")
    .range(0, 9999);
  if (error) throw new Error(`Curve read failed: ${error.message}`);
  if (!data.length) throw new Error(`Curve ${version} has no nodes`);
  return data.map((r) => ({ elevationM: Number(r.elevation_m), areaM2: Number(r.area_m2) }));
}

async function readObservations(db: SupabaseClient, from: string, to: string): Promise<ObservationValue[]> {
  const rows: ObservationValue[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await db
      .from("observations")
      .select("date, variable, value")
      .gte("date", from)
      .lte("date", to)
      .order("date")
      .order("station_id")
      .order("variable")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`Observation read failed: ${error.message}`);
    rows.push(...data.map((r) => ({ date: r.date, variable: r.variable, value: Number(r.value) })));
    if (data.length < PAGE_SIZE) return rows;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Use POST" });
  if (!authorized(request)) return json(401, { error: "Unauthorized" });

  let range;
  try {
    range = parseComputeRequest(await request.json().catch(() => ({})), new Date());
  } catch (error) {
    if (error instanceof ComputeRequestError) return json(400, { error: error.message });
    throw error;
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const run = await db.from("pipeline_runs").insert({ task: "compute_daily", detail: range }).select("id").single();
  if (run.error) return json(500, { error: `Could not open run: ${run.error.message}` });
  const runId = run.data.id as number;

  const finish = (status: "ok" | "warning" | "failed", records: number, message: string, detail: object) =>
    db.from("pipeline_runs").update({
      status,
      records,
      message,
      finished_at: new Date().toISOString(),
      detail: { ...range, ...detail },
    }).eq("id", runId);

  try {
    const model = await readModel(db);
    const [curve, observations] = await Promise.all([
      readCurve(db, model.areaCurveVersion),
      readObservations(db, range.from, range.to),
    ]);
    const rows = computeRange({
      ...range,
      model,
      curve,
      observations,
      runId,
      computedAt: new Date().toISOString(),
    });

    const upsert = await db.from("daily_estimates").upsert(rows, { onConflict: "date,model_version" });
    if (upsert.error) throw new Error(`Upsert failed: ${upsert.error.message}`);

    const evaluated = rows.filter((r) => r.status === "evaluated").length;
    const reasons: Record<string, number> = {};
    for (const r of rows) if (r.reason) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
    const status = evaluated === rows.length ? "ok" : "warning";
    await finish(status, rows.length, `${evaluated} de ${rows.length} días evaluados (${model.id})`, {
      model: model.id,
      evaluated,
      not_evaluable: rows.length - evaluated,
      reasons,
    });
    return json(200, { run_id: runId, status, days: rows.length, evaluated });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finish("failed", 0, message, {});
    return json(500, { run_id: runId, status: "failed", error: message });
  }
});
