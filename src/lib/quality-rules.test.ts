import assert from "node:assert/strict";
import { test } from "node:test";
import { evaporationStep, sourceOfReason } from "./quality-rules.ts";

test("reasons map to their variable and station", () => {
  assert.equal(sourceOfReason("Falta radiación solar").stationCode, "03820004-6");
  assert.equal(sourceOfReason("Falta cota del embalse").stationCode, "03820005-4");
  assert.equal(sourceOfReason("Cota 655 m fuera de la curva A(H) (622–653,4 m)").variable, "Cota fuera de A(H)");
  assert.equal(sourceOfReason("Valor fuera de rango físico: presión = 2000").variable, "Control de calidad");
  assert.equal(sourceOfReason("Temperatura mínima mayor que la máxima").variable, "Control de calidad");
  assert.equal(sourceOfReason("Sin registro de cálculo").variable, "Cálculo diario");
});

test("evaporation steps are monotonic", () => {
  assert.deepEqual([0, 1.99, 2, 3.9, 4, 5.9, 6, 9].map(evaporationStep), [0, 0, 1, 1, 2, 2, 3, 3]);
});
