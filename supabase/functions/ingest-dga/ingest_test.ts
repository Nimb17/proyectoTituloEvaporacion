import { assertEquals, assertThrows } from "@std/assert";
import { addDays, lastClosedDay } from "../_shared/dates.ts";
import { parseDailyTable, parseDgaNumber, type ParameterToken } from "./dgasat.ts";
import { incompleteDays, parseIngestRequest, selectParameters, toObservations } from "./ingest.ts";
import { STATIONS } from "./stations.ts";

const LEVEL: ParameterToken = { raw: "03820005-4_29_Nivel de Lago (m)", id: 29, name: "Nivel de Lago", unit: "m" };

const table = (rows: string) => `
<table id="datos">
  <tr><th>Nro.</th><th>Fecha-Hora de Medicion</th><th>Nivel de Lago (m) Min</th><th>Max</th><th>Media</th></tr>
  ${rows}
</table>`;

Deno.test("parseDgaNumber: decimals, comma, blanks and sentinels", () => {
  assertEquals(parseDgaNumber("646.966"), 646.966);
  assertEquals(parseDgaNumber("16,5"), 16.5);
  assertEquals(parseDgaNumber("0"), 0);
  assertEquals(parseDgaNumber(""), null);
  assertEquals(parseDgaNumber("-99.000"), null);
  assertEquals(parseDgaNumber("-100"), null);
  assertEquals(parseDgaNumber("abc"), null);
});

Deno.test("parseDailyTable reads rows and converts dates", () => {
  const rows = parseDailyTable(
    table(`<tr><td>1</td><td>10/11/2026</td><td>646.92</td><td>647.02</td><td>646.966</td></tr>`),
    [LEVEL],
  );
  assertEquals(rows.length, 1);
  assertEquals(rows[0].date, "2026-11-10");
  assertEquals(rows[0].values.get(29), { min: 646.92, max: 647.02, mean: 646.966 });
});

Deno.test("a sentinel in any statistic nulls the whole parameter for that day", () => {
  const rows = parseDailyTable(
    table(`<tr><td>1</td><td>27/09/2026</td><td>-100.000</td><td>647.1</td><td>-77.5</td></tr>`),
    [LEVEL],
  );
  assertEquals(rows[0].values.get(29), { min: null, max: null, mean: null });
});

Deno.test("a short row fails instead of shifting columns", () => {
  assertThrows(() => parseDailyTable(table(`<tr><td>1</td><td>10/11/2026</td><td>1</td></tr>`), [LEVEL]));
});

Deno.test("missing values produce no observation, never a zero", () => {
  const rows = parseDailyTable(
    table(`
      <tr><td>1</td><td>26/09/2026</td><td>647.0</td><td>647.2</td><td>647.1</td></tr>
      <tr><td>2</td><td>27/09/2026</td><td>-100.000</td><td>-100.000</td><td>-100.000</td></tr>`),
    [LEVEL],
  );
  const observations = toObservations(STATIONS.elevation, 2, rows, 9, "t", { from: "2026-09-26", to: "2026-09-28" });
  assertEquals(observations.map((o) => [o.date, o.variable, o.value]), [["2026-09-26", "reservoir_elevation", 647.1]]);
  assertEquals(
    incompleteDays(STATIONS.elevation, observations, "2026-09-26", "2026-09-28").map((d) => d.date),
    ["2026-09-27", "2026-09-28"],
  );
});

Deno.test("lastClosedDay excludes today and waits for the publication margin", () => {
  // 2026-11-20 05:00 UTC = 02:00 Santiago (UTC-3): yesterday (19th) is closed.
  assertEquals(lastClosedDay(new Date("2026-11-20T05:00:00Z")), "2026-11-19");
  // 2026-11-20 04:00 UTC = 01:00 Santiago: still within the margin -> 18th.
  assertEquals(lastClosedDay(new Date("2026-11-20T04:00:00Z")), "2026-11-18");
});

Deno.test("parseIngestRequest defaults and limits", () => {
  const now = new Date("2026-11-20T12:00:00Z");
  const request = parseIngestRequest({ station: "meteo" }, now);
  assertEquals([request.from, request.to], [addDays("2026-11-19", -6), "2026-11-19"]);
  assertThrows(() => parseIngestRequest({ station: "x" }, now));
  assertThrows(() => parseIngestRequest({ station: "meteo", to: "2026-11-20" }, now)); // today
  assertThrows(() => parseIngestRequest({ station: "meteo", from: "2025-01-01", to: "2026-11-19" }, now));
  assertThrows(() => parseIngestRequest({ station: "meteo", from: "2026-02-30", to: "2026-03-02" }, now));
});

Deno.test("selectParameters rejects an unexpected unit", () => {
  assertEquals(selectParameters(STATIONS.elevation, [LEVEL]).map((p) => p.id), [29]);
  assertThrows(() => selectParameters(STATIONS.elevation, [{ ...LEVEL, unit: "cm" }]));
  assertThrows(() => selectParameters(STATIONS.elevation, []));
});
