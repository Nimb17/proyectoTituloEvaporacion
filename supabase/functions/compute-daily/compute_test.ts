import { assert, assertAlmostEquals, assertEquals, assertThrows } from "@std/assert";
import { areaAt } from "./area-curve.ts";
import { computeRange, type Model, parseComputeRequest } from "./compute.ts";
import { type DayInputs, priestleyTaylor } from "./priestley-taylor.ts";

const MODEL: Model = {
  id: "PT-1.0",
  alpha: 1.26,
  waterAlbedo: 0.08,
  soilHeatFluxMj: 0,
  latentHeatMjKg: 2.45,
  latitudeDeg: -28.670723748961564,
  siteAltitudeM: 560,
  cloudinessFloor: true,
  areaCurveVersion: "JVRH",
  minElevationM: 622,
  maxElevationM: 653.4,
};

const day = (date: string, v: number[]): DayInputs => ({
  date,
  solarRadiationWm2: v[0],
  airTempMin: v[1],
  airTempMax: v[2],
  airTempMean: v[3],
  relativeHumidityMin: v[4],
  relativeHumidityMax: v[5],
  airPressureMb: v[6],
});

// Reference: guintuiMonitor lab/r3-07-exploracion/penman-junta (days.csv: rn, pt).
const REFERENCE: [DayInputs, number, number][] = [
  [day("2025-12-18", [363.771, 12.8, 29.1, 20.733, 33, 84, 950.175]), 22.739, 8.238],
  [day("2026-02-15", [320.208, 15.7, 30.9, 22.71, 38, 84, 950.325]), 19.968, 7.454],
  [day("2026-09-10", [162, 9.3, 17, 13.275, 66, 91, 952.562]), 10.0, 3.143],
];

Deno.test("Priestley-Taylor matches the guintuiMonitor reference days", () => {
  for (const [inputs, rn, pt] of REFERENCE) {
    const result = priestleyTaylor(inputs, MODEL);
    assert(result.ok, inputs.date);
    assertAlmostEquals(result.netRadiation.rnMj, rn, 0.01, `Rn ${inputs.date}`);
    assertAlmostEquals(result.evaporationMm, pt, 0.01, `E ${inputs.date}`);
  }
});

Deno.test("missing or impossible inputs are not evaluable, never zero", () => {
  const base = REFERENCE[0][0];
  assertEquals(priestleyTaylor({ ...base, solarRadiationWm2: null }, MODEL), {
    ok: false,
    reason: "Falta radiación solar",
  });
  assertEquals(priestleyTaylor({ ...base, relativeHumidityMax: null }, MODEL).ok, false);
  const swapped = priestleyTaylor({ ...base, airTempMin: 30, airTempMax: 10 }, MODEL);
  assertEquals(swapped, { ok: false, reason: "Temperatura mínima mayor que la máxima" });
  assertEquals(priestleyTaylor({ ...base, relativeHumidityMin: 120 }, MODEL).ok, false);
});

Deno.test("areaAt interpolates and never extrapolates", () => {
  const nodes = [
    { elevationM: 622, areaM2: 100 },
    { elevationM: 622.1, areaM2: 200 },
    { elevationM: 622.2, areaM2: 400 },
  ];
  assertAlmostEquals(areaAt(nodes, 622.05)!, 150, 1e-9);
  assertEquals(areaAt(nodes, 622.1), 200);
  assertEquals(areaAt(nodes, 622.2), 400);
  assertEquals(areaAt(nodes, 621.99), null);
  assertEquals(areaAt(nodes, 622.21), null);
});

const CURVE = [
  { elevationM: 640, areaM2: 3_000_000 },
  { elevationM: 650, areaM2: 3_200_000 },
];
const obs = (date: string, values: Record<string, number>) =>
  Object.entries(values).map(([variable, value]) => ({ date, variable, value }));
const FULL = {
  solar_radiation: 363.771,
  air_temp_min: 12.8,
  air_temp_max: 29.1,
  air_temp_mean: 20.733,
  relative_humidity_min: 33,
  relative_humidity_max: 84,
  air_pressure: 950.175,
};

Deno.test("computeRange: one row per day, V = E/1000 * A, reasons for gaps", () => {
  const rows = computeRange({
    from: "2025-12-17",
    to: "2025-12-20",
    model: MODEL,
    curve: CURVE,
    runId: 1,
    computedAt: "t",
    observations: [
      ...obs("2025-12-17", { ...FULL, reservoir_elevation: 645 }),
      ...obs("2025-12-18", { ...FULL }), // no level
      ...obs("2025-12-19", { ...FULL, reservoir_elevation: 655 }), // outside the curve
      // 2025-12-20: nothing at all
    ],
  });
  assertEquals(rows.map((r) => r.date), ["2025-12-17", "2025-12-18", "2025-12-19", "2025-12-20"]);

  const [ok, noLevel, outside, empty] = rows;
  assertEquals(ok.status, "evaluated");
  assertEquals(ok.area_m2, 3_100_000);
  assertAlmostEquals(ok.volume_m3!, (ok.evaporation_mm! / 1000) * 3_100_000, 1e-6);

  assertEquals([noLevel.status, noLevel.reason, noLevel.evaporation_mm], ["not_evaluable", "Falta cota del embalse", null]);
  assertEquals(outside.status, "not_evaluable");
  assert(outside.reason!.includes("fuera de la curva"));
  assertEquals(outside.area_m2, null);
  assertEquals([empty.status, empty.reason, empty.volume_m3], ["not_evaluable", "Falta radiación solar", null]);
});

Deno.test("parseComputeRequest defaults to the last 7 closed days", () => {
  const now = new Date("2026-11-20T12:00:00Z");
  assertEquals(parseComputeRequest({}, now), { from: "2026-11-13", to: "2026-11-19" });
  assertThrows(() => parseComputeRequest({ to: "2026-11-20" }, now));
  assertThrows(() => parseComputeRequest({ from: "2024-01-01", to: "2026-11-19" }, now));
});
