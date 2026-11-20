import { assert, assertAlmostEquals, assertEquals, assertThrows } from "@std/assert";
import { RESERVOIR_RING } from "./reservoir.ts";
import { isUsable, lakeCloudFromHistogram, ringAreaM2, satelliteCode } from "./scenes.ts";

Deno.test("satelliteCode maps STAC platforms", () => {
  assertEquals(satelliteCode("Sentinel-2B"), "S2B");
  assertEquals(satelliteCode("sentinel-2c"), "S2C");
  assertThrows(() => satelliteCode("Landsat-9"));
});

Deno.test("lake outline area is in the expected range (4-5 km2 at full level)", () => {
  const km2 = ringAreaM2(RESERVOIR_RING) / 1e6;
  assert(km2 > 3.5 && km2 < 5.5, `area ${km2}`);
});

Deno.test("cloud share counts SCL 3/8/9/10 over valid pixels only", () => {
  // Real histogram of 2026-11-13 over the lake: 1 medium-cloud pixel.
  const clear = lakeCloudFromHistogram([1889, 61, 1331, 7569, 283, 1], [2, 4, 5, 6, 7, 8]);
  assertAlmostEquals(clear.cloudPct, (100 * 1) / 11134, 1e-9);
  assert(isUsable(clear));

  const cloudy = lakeCloudFromHistogram([500, 6000, 4000], [6, 8, 9]);
  assertAlmostEquals(cloudy.cloudPct, 95.238, 1e-3);
  assertEquals(isUsable(cloudy), false);

  const partial = lakeCloudFromHistogram([9000, 3000], [0, 6]); // tile edge: mostly no-data
  assertEquals(partial.cloudPct, 0);
  assertEquals(isUsable(partial), false);
});
