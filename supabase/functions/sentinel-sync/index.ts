// Edge Function: weekly Sentinel-2 reference scene of Embalse Santa Juana.
//
// POST /functions/v1/sentinel-sync
//   headers: x-ingest-secret: <INGEST_SECRET>
//   body:    { "from"?: "YYYY-MM-DD", "to"?: "YYYY-MM-DD" }   (max 70 days)
// Defaults to the last 8 days. For each ISO week in the range it keeps the best
// scene: true-colour WebP in Storage (bucket "sentinel") plus a sentinel_scenes
// row. Weeks without a usable scene are stored with usable = false and the
// cloud cover that ruled them out. Upserts, so re-running a range is safe.

import { createClient } from "@supabase/supabase-js";
import { addDays, daysBetweenInclusive, isIsoDate, santiagoDate } from "../_shared/dates.ts";
import { authorized, json } from "../_shared/http.ts";
import {
  IMAGE_SIZE,
  MAX_CLOUD_PCT,
  pickScene,
  renderScene,
  satelliteCode,
  searchScenes,
  type StacItem,
} from "./scenes.ts";

const MAX_RANGE_DAYS = 70;

function weekStart(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - ((value.getUTCDay() + 6) % 7));
  return value.toISOString().slice(0, 10);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Use POST" });
  if (!authorized(request)) return json(401, { error: "Unauthorized" });

  const body = await request.json().catch(() => ({}));
  const today = santiagoDate(new Date());
  const to = body?.to ?? today;
  const from = body?.from ?? addDays(to, -7);
  if (!isIsoDate(from) || !isIsoDate(to) || from > to || to > today) {
    return json(400, { error: "from/to must be YYYY-MM-DD, from <= to <= today" });
  }
  if (daysBetweenInclusive(from, to) > MAX_RANGE_DAYS) {
    return json(400, { error: `range must be at most ${MAX_RANGE_DAYS} days` });
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const run = await db
    .from("pipeline_runs")
    .insert({ task: "sentinel_sync", detail: { from, to } })
    .select("id")
    .single();
  if (run.error) return json(500, { error: `Could not open run: ${run.error.message}` });
  const runId = run.data.id as number;

  const finish = (status: "ok" | "warning" | "failed", records: number, message: string, detail: object) =>
    db.from("pipeline_runs").update({
      status,
      records,
      message,
      finished_at: new Date().toISOString(),
      detail: { from, to, ...detail },
    }).eq("id", runId);

  try {
    const items = await searchScenes(from, to);
    const weeks = new Map<string, StacItem[]>();
    for (const item of items) {
      const week = weekStart(santiagoDate(new Date(item.datetime)));
      weeks.set(week, [...(weeks.get(week) ?? []), item]);
    }

    const results: { week: string; date: string; satellite: string; usable: boolean; cloudPct: number }[] = [];
    for (const [week, weekItems] of weeks) {
      const pick = await pickScene(weekItems);
      if (!pick) continue;
      const acquiredOn = santiagoDate(new Date(pick.item.datetime));
      const satellite = satelliteCode(pick.item.platform);
      let storagePath: string | null = null;
      if (pick.usable) {
        storagePath = `scenes/${acquiredOn}_${satellite}.webp`;
        const image = await renderScene(pick.item.id);
        const upload = await db.storage
          .from("sentinel")
          .upload(storagePath, image, { contentType: "image/webp", upsert: true, cacheControl: "604800" });
        if (upload.error) throw new Error(`Upload failed: ${upload.error.message}`);
      }
      const row = {
        acquired_on: acquiredOn,
        satellite,
        cloud_pct: Number(pick.cloud.cloudPct.toFixed(2)),
        usable: pick.usable,
        storage_path: storagePath,
        run_id: runId,
        metadata: {
          stac_id: pick.item.id,
          acquired_at: pick.item.datetime,
          week_start: week,
          mgrs_tile: pick.item.mgrsTile,
          relative_orbit: pick.item.relativeOrbit,
          sun_zenith_deg: pick.item.sunZenith,
          tile_cloud_pct: pick.item.tileCloudPct,
          lake_coverage: Number(pick.cloud.coverage.toFixed(3)),
          lake_valid_pixels: pick.cloud.validPixels,
          scl_histogram: pick.cloud.histogram,
          candidates: pick.candidates,
          reason: pick.usable ? null : `Nubosidad sobre el embalse ${pick.cloud.cloudPct.toFixed(0)} % (> ${MAX_CLOUD_PCT} %) o cobertura insuficiente`,
          source: "Copernicus Sentinel-2 L2A vía Microsoft Planetary Computer",
          image: pick.usable
            ? { width: IMAGE_SIZE.width, height: IMAGE_SIZE.height, crs: "EPSG:32719", bands: "B04-B03-B02" }
            : null,
        },
      };
      const upsert = await db.from("sentinel_scenes").upsert(row, { onConflict: "acquired_on,satellite" });
      if (upsert.error) throw new Error(`Scene upsert failed: ${upsert.error.message}`);
      // A week keeps a single scene: drop any other row stored for it earlier.
      await db
        .from("sentinel_scenes")
        .delete()
        .eq("metadata->>week_start", week)
        .neq("acquired_on", acquiredOn);
      results.push({ week, date: acquiredOn, satellite, usable: pick.usable, cloudPct: pick.cloud.cloudPct });
    }

    const usable = results.filter((r) => r.usable).length;
    const status = results.length > 0 && usable === results.length ? "ok" : "warning";
    await finish(status, results.length, `${usable} de ${results.length} semanas con escena apta`, {
      scenes_found: items.length,
      weeks: results,
    });
    return json(200, { run_id: runId, status, weeks: results.length, usable });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finish("failed", 0, message, {});
    return json(500, { run_id: runId, status: "failed", error: message });
  }
});
