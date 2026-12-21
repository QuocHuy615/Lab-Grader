import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { createHttpMetrics } from "../src/observability/activity-metrics.ts";
import {
  readQueueMetricsPort,
  startQueueMetricsServer,
} from "../src/observability/queue-metrics.server.ts";

test("HTTP metrics count completed responses by status class without exposing paths", async (t) => {
  const metrics = createHttpMetrics();
  const app = express();
  app.use(metrics.observe);
  app.get("/example", (_request, response) => response.status(204).end());
  app.get("/failure", (_request, response) => response.status(503).end());
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const path of ["example", "different-student-path", "failure"])
    await fetch(`${base}/${path}`);
  const samples = metrics.render().join("\n");
  for (const status of [2, 4, 5])
    assert.ok(samples.includes(`{status_class="${status}xx"} 1`));
  assert.doesNotMatch(samples, /different-student-path/);
});

test("metrics listener is optional and accepts only a valid dedicated port", () => {
  assert.equal(readQueueMetricsPort(undefined), undefined);
  assert.equal(readQueueMetricsPort("9464"), 9464);
  for (const port of ["0", "65536", "80.5", "abc"]) {
    assert.throws(() => readQueueMetricsPort(port), /METRICS_PORT/);
  }
});

test("metrics are served on loopback and a failed scrape reports service unavailable", async (t) => {
  let fail = false;
  let latency = 42;
  const server = startQueueMetricsServer(async () => {
    if (fail) throw new Error("database detail");
    return {
      waitingJobs: 7,
      oldestWaitingSeconds: 13,
      resultLatencyP50Seconds: latency,
      resultLatencyP95Seconds: latency,
      sloEligible: 8,
      sloWithinTarget: 7,
    };
  }, 0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");

  const address = server.address();
  assert.equal(address.address, "127.0.0.1");
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(`${url}/metrics`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(
    response.headers.get("content-type"),
    /text\/plain; version=0\.0\.4/,
  );
  const samples = await response.text();
  assert.match(samples, /leetkob_judge_queue_waiting_jobs 7\n/);
  assert.match(samples, /leetkob_judge_queue_oldest_waiting_seconds 13\n/);
  assert.match(
    samples,
    /leetkob_submission_result_latency_seconds\{quantile="0.95"\} 42\n/,
  );
  assert.match(samples, /leetkob_submission_slo_within_target 7\n/);

  latency = null;
  assert.doesNotMatch(
    await (await fetch(`${url}/metrics`)).text(),
    /quantile=/,
  );
  assert.equal((await fetch(`${url}/version`)).status, 404);
  assert.equal((await fetch(`${url}/metrics`, { method: "POST" })).status, 405);
  fail = true;
  const failure = await fetch(`${url}/metrics`);
  assert.equal(failure.status, 503);
  assert.equal(await failure.text(), "");
});
