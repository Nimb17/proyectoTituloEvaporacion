import assert from "node:assert/strict";
import { test } from "node:test";
import { needsAttention, runStatusView, TASK_PARAM, TASKS, taskFromParam } from "./run-status.ts";

test("cloudy Sentinel-2 weeks are not a pipeline warning", () => {
  assert.equal(runStatusView({ task: "sentinel_sync", status: "warning" }).label, "OK");
  assert.equal(runStatusView({ task: "sentinel_sync", status: "failed" }).label, "Falló");
});

test("DGA warnings keep their warning badge", () => {
  assert.equal(runStatusView({ task: "ingest_meteo", status: "warning" }).tone, "advertencia");
  assert.equal(runStatusView({ task: "compute_daily", status: "ok" }).tone, "evaluado");
});

test("task URL params round-trip and reject unknown values", () => {
  for (const task of TASKS) assert.equal(taskFromParam(TASK_PARAM[task]), task);
  assert.equal(taskFromParam("ingest_meteo"), null);
  assert.equal(taskFromParam(undefined), null);
});

test("only failed or missing runs need attention", () => {
  assert.equal(needsAttention(undefined), true);
  assert.equal(needsAttention({ task: "compute_daily", status: "failed" }), true);
  assert.equal(needsAttention({ task: "ingest_meteo", status: "warning" }), false);
});
