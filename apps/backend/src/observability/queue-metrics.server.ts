import { createServer } from "node:http";
import type { QueueMetrics } from "./queue-metrics.repository.js";

function gauge(
  name: string,
  help: string,
  samples: ReadonlyArray<readonly [string, number | null]>,
): string[] {
  return [
    `# HELP ${name} ${help}`,
    `# TYPE ${name} gauge`,
    ...samples
      .filter(([, value]) => value !== null)
      .map(([labels, value]) => `${name}${labels} ${value}`),
  ];
}

function renderMetrics(metrics: QueueMetrics): string {
  return [
    ...gauge("leetkob_judge_queue_waiting_jobs", "Jobs in queued status.", [
      ["", metrics.waitingJobs],
    ]),
    ...gauge(
      "leetkob_judge_queue_oldest_waiting_seconds",
      "Seconds since the oldest queued job was created, or zero when empty.",
      [["", metrics.oldestWaitingSeconds]],
    ),
    ...gauge(
      "leetkob_submission_result_latency_seconds",
      "Time from submission to persisted verdict for results completed in the last 15 minutes.",
      [
        ['{quantile="0.5"}', metrics.resultLatencyP50Seconds],
        ['{quantile="0.95"}', metrics.resultLatencyP95Seconds],
      ],
    ),
    ...gauge(
      "leetkob_submission_slo_eligible",
      "Submissions in the 15-minute window ending 60 seconds ago.",
      [["", metrics.sloEligible]],
    ),
    ...gauge(
      "leetkob_submission_slo_within_target",
      "Eligible submissions with a verdict persisted within 60 seconds.",
      [["", metrics.sloWithinTarget]],
    ),
  ].join("\n");
}

export function readQueueMetricsPort(value: string | undefined) {
  if (!value) return undefined;
  if (!/^[0-9]+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
    throw new Error("METRICS_PORT must be an integer between 1 and 65535.");
  }
  return Number(value);
}

export function startQueueMetricsServer(
  readMetrics: () => Promise<QueueMetrics>,
  port: number,
  readActivity?: () => Promise<string[]>,
) {
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.url !== "/metrics") {
      res.writeHead(404).end();
      return;
    }
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return;
    }

    try {
      const [metrics, activity] = await Promise.all([
        readMetrics(),
        readActivity?.(),
      ]);
      res
        .writeHead(200, {
          "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        })
        .end([renderMetrics(metrics), ...(activity ?? []), ""].join("\n"));
    } catch {
      res.writeHead(503).end();
    }
  });

  return server.listen(port, "127.0.0.1");
}
