import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { supabaseUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

// Sentinel-2 scenes (RF-11): one per ISO week, visual reference only.

export type Scene = {
  acquiredOn: string;
  acquiredAt: string | null;
  weekStart: string;
  satellite: string;
  cloudPct: number | null;
  usable: boolean;
  imageUrl: string | null;
  reason: string | null;
  stacId: string | null;
  mgrsTile: string | null;
  relativeOrbit: number | null;
  sunZenithDeg: number | null;
  tileCloudPct: number | null;
  lakeCoverage: number | null;
};

const publicUrl = (path: string) => `${supabaseUrl}/storage/v1/object/public/sentinel/${path}`;

export async function getScenes(): Promise<Scene[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("sentinel-scenes");
  const { data, error } = await createPublicClient()
    .from("sentinel_scenes")
    .select("acquired_on, satellite, cloud_pct, usable, storage_path, metadata")
    .order("acquired_on", { ascending: true })
    .range(0, 9999);
  if (error) throw new Error(error.message);
  return data.map((row) => {
    const m = (row.metadata ?? {}) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    return {
      acquiredOn: row.acquired_on,
      acquiredAt: (m.acquired_at as string) ?? null,
      weekStart: (m.week_start as string) ?? row.acquired_on,
      satellite: row.satellite,
      cloudPct: row.cloud_pct === null ? null : Number(row.cloud_pct),
      usable: row.usable,
      imageUrl: row.usable && row.storage_path ? publicUrl(row.storage_path) : null,
      reason: (m.reason as string) ?? null,
      stacId: (m.stac_id as string) ?? null,
      mgrsTile: (m.mgrs_tile as string) ?? null,
      relativeOrbit: num(m.relative_orbit),
      sunZenithDeg: num(m.sun_zenith_deg),
      tileCloudPct: num(m.tile_cloud_pct),
      lakeCoverage: num(m.lake_coverage),
    };
  });
}

/** ISO week number (1-53) of a date. */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}
