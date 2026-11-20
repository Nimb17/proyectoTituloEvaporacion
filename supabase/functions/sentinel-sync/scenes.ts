// Sentinel-2 L2A scenes from Microsoft Planetary Computer (STAC + data API).
// Visual reference only (RF-11): nothing here feeds the evaporation calculation.

import { FRAME_BBOX, RESERVOIR_RING } from "./reservoir.ts";

const STAC_SEARCH = "https://planetarycomputer.microsoft.com/api/stac/v1/search";
const DATA_API = "https://planetarycomputer.microsoft.com/api/data/v1/item";
const COLLECTION = "sentinel-2-l2a";
const TIMEOUT_MS = 60_000;

/** SCL classes counted as cloud: cloud shadow, medium and high cloud, thin cirrus. */
export const CLOUD_CLASSES = [3, 8, 9, 10];
/** A week's scene is usable when cloud over the lake stays at or below this. */
export const MAX_CLOUD_PCT = 20;
/** And when the scene covers at least this share of the lake (tile edges, no-data). */
export const MIN_LAKE_COVERAGE = 0.9;
/** SCL is a 20 m band. */
const SCL_PIXEL_M2 = 400;
/** Candidates checked per week, best tile cloud cover first. */
const MAX_CANDIDATES = 4;

export type StacItem = {
  id: string;
  datetime: string;
  platform: string;
  tileCloudPct: number | null;
  mgrsTile: string | null;
  relativeOrbit: number | null;
  sunZenith: number | null;
};

export type LakeCloud = { cloudPct: number; validPixels: number; coverage: number; histogram: Record<string, number> };

async function request(url: string, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        await response.body?.cancel();
      } else {
        return response;
      }
    } catch (error) {
      if (attempt >= 2) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
  }
}

/** "S2B" from "Sentinel-2B". */
export function satelliteCode(platform: string): string {
  const letter = /sentinel-2([abc])/i.exec(platform)?.[1];
  if (!letter) throw new Error(`Unexpected platform ${platform}`);
  return `S2${letter.toUpperCase()}`;
}

/** Planar area of a lon/lat ring in m2 (equirectangular, fine at this scale). */
export function ringAreaM2(ring: [number, number][]): number {
  const lat0 = (ring.reduce((s, p) => s + p[1], 0) / ring.length) * (Math.PI / 180);
  const mx = 111_320 * Math.cos(lat0);
  const my = 110_574;
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * mx * (ring[i + 1][1] * my) - ring[i + 1][0] * mx * (ring[i][1] * my);
  }
  return Math.abs(sum) / 2;
}

const LAKE_PIXELS = ringAreaM2(RESERVOIR_RING) / SCL_PIXEL_M2;

/** Cloud share and coverage from an SCL histogram over the lake polygon. */
export function lakeCloudFromHistogram(counts: number[], classes: number[]): LakeCloud {
  const histogram: Record<string, number> = {};
  let valid = 0;
  let cloud = 0;
  classes.forEach((cls, i) => {
    histogram[String(cls)] = counts[i];
    if (cls === 0) return; // no data
    valid += counts[i];
    if (CLOUD_CLASSES.includes(cls)) cloud += counts[i];
  });
  return {
    cloudPct: valid === 0 ? 100 : (100 * cloud) / valid,
    validPixels: valid,
    coverage: Math.min(1, valid / LAKE_PIXELS),
    histogram,
  };
}

export function isUsable(cloud: LakeCloud): boolean {
  return cloud.cloudPct <= MAX_CLOUD_PCT && cloud.coverage >= MIN_LAKE_COVERAGE;
}

export async function searchScenes(from: string, to: string): Promise<StacItem[]> {
  const response = await request(STAC_SEARCH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      collections: [COLLECTION],
      bbox: FRAME_BBOX,
      datetime: `${from}T00:00:00Z/${to}T23:59:59Z`,
      limit: 100,
      sortby: [{ field: "datetime", direction: "asc" }],
    }),
  });
  if (!response.ok) throw new Error(`STAC search failed with HTTP ${response.status}`);
  const body = await response.json();
  return (body.features ?? []).map((f: { id: string; properties: Record<string, unknown> }) => ({
    id: f.id,
    datetime: String(f.properties.datetime),
    platform: String(f.properties.platform),
    tileCloudPct: typeof f.properties["eo:cloud_cover"] === "number" ? f.properties["eo:cloud_cover"] : null,
    mgrsTile: (f.properties["s2:mgrs_tile"] as string) ?? null,
    relativeOrbit: (f.properties["sat:relative_orbit"] as number) ?? null,
    sunZenith: (f.properties["s2:mean_solar_zenith"] as number) ?? null,
  }));
}

export async function lakeCloud(itemId: string): Promise<LakeCloud> {
  const url = `${DATA_API}/statistics?collection=${COLLECTION}&item=${encodeURIComponent(itemId)}&assets=SCL&categorical=true`;
  const response = await request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [RESERVOIR_RING] },
    }),
  });
  if (!response.ok) throw new Error(`Statistics failed for ${itemId} with HTTP ${response.status}`);
  const body = await response.json();
  const stats = Object.values((body.properties?.statistics ?? {}) as Record<string, { histogram: number[][] }>)[0];
  if (!stats?.histogram) throw new Error(`No SCL histogram for ${itemId}`);
  return lakeCloudFromHistogram(stats.histogram[0], stats.histogram[1]);
}

/**
 * Output size of the published image. The frame spans ~10.7 x 5.2 km; rendering
 * in UTM 19S (EPSG:32719) at this size keeps true proportions (~8.7 m/px). A
 * lon/lat render would stretch the image ~14 % horizontally at this latitude.
 */
export const IMAGE_SIZE = { width: 1240, height: 600 } as const;
const IMAGE_CRS = "EPSG:32719";

/** True-colour WebP of the frame (B04/B03/B02 "visual" asset, 10 m). */
export async function renderScene(itemId: string): Promise<Uint8Array> {
  const [w, s, e, n] = FRAME_BBOX;
  const url =
    `${DATA_API}/bbox/${w},${s},${e},${n}/${IMAGE_SIZE.width}x${IMAGE_SIZE.height}.webp` +
    `?collection=${COLLECTION}&item=${encodeURIComponent(itemId)}&assets=visual&dst_crs=${IMAGE_CRS}`;
  const response = await request(url);
  if (!response.ok) throw new Error(`Render failed for ${itemId} with HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export type WeekPick = {
  item: StacItem;
  cloud: LakeCloud;
  usable: boolean;
  candidates: number;
};

/** Best scene of a week: the first usable one by lake cloud, else the least cloudy. */
export async function pickScene(items: StacItem[]): Promise<WeekPick | null> {
  if (items.length === 0) return null;
  const ordered = [...items]
    .sort((a, b) => (a.tileCloudPct ?? 100) - (b.tileCloudPct ?? 100))
    .slice(0, MAX_CANDIDATES);
  let best: WeekPick | null = null;
  for (const item of ordered) {
    const cloud = await lakeCloud(item.id);
    const usable = isUsable(cloud);
    const pick = { item, cloud, usable, candidates: items.length };
    if (
      !best ||
      (usable && !best.usable) ||
      (usable === best.usable && cloud.cloudPct < best.cloud.cloudPct)
    ) {
      best = pick;
    }
  }
  return best;
}
