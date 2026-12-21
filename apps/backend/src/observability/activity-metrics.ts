import type { RequestHandler } from "express";
import type pg from "pg";

export function createHttpMetrics() {
  const counts = new Map<number, number>();
  const observe: RequestHandler = (_request, response, next) => {
    response.once("finish", () => {
      const statusClass = Math.floor(response.statusCode / 100);
      counts.set(statusClass, (counts.get(statusClass) ?? 0) + 1);
    });
    next();
  };
  return {
    observe,
    render() {
      return [
        "# HELP leetkob_http_responses_total Completed API responses by HTTP status class.",
        "# TYPE leetkob_http_responses_total counter",
        ...[1, 2, 3, 4, 5].map(
          (status) =>
            `leetkob_http_responses_total{status_class="${status}xx"} ${counts.get(status) ?? 0}`,
        ),
      ];
    },
  };
}

interface ModelActivity {
  calls: number;
  errors: number;
  timeouts: number;
  latencyP95: number | null;
  reviewCount: number;
  unsureCount: number;
  inputTokens: number;
  outputTokens: number;
  callsWithTokens: number;
  maxLabCalls: number;
}

export async function renderModelActivity(pool: pg.Pool, callLimit: number) {
  const { rows } = await pool.query<ModelActivity>(`
    WITH recent AS MATERIALIZED (
      SELECT semantic_review -> 'report' AS report
      FROM leetkob.judge_results
      WHERE completed_at > now() - INTERVAL '15 minutes'
        AND semantic_review IS NOT NULL
    ), calls AS (
      SELECT
        count(*)::double precision AS "calls",
        count(*) FILTER (WHERE item ->> 'outcome' = 'provider-error')::double precision AS "errors",
        count(*) FILTER (WHERE item ->> 'outcome' = 'timeout')::double precision AS "timeouts",
        percentile_cont(0.95) WITHIN GROUP (
          ORDER BY (item ->> 'elapsedMs')::double precision / 1000
        ) AS "latencyP95",
        COALESCE(sum((item -> 'metadata' ->> 'inputTokens')::bigint), 0)::double precision AS "inputTokens",
        COALESCE(sum((item -> 'metadata' ->> 'outputTokens')::bigint), 0)::double precision AS "outputTokens",
        count(*) FILTER (
          WHERE item -> 'metadata' ->> 'inputTokens' IS NOT NULL
            AND item -> 'metadata' ->> 'outputTokens' IS NOT NULL
        )::double precision AS "callsWithTokens"
      FROM recent CROSS JOIN LATERAL jsonb_array_elements(report -> 'calls') AS item
    ), reviews AS (
      SELECT count(*)::double precision AS "reviewCount",
             count(*) FILTER (WHERE item ->> 'verdict' = 'unsure')::double precision AS "unsureCount"
      FROM recent CROSS JOIN LATERAL jsonb_array_elements(report -> 'decisions') AS item
    )
    SELECT calls.*, reviews.*,
      (SELECT COALESCE(max(calls), 0)::double precision FROM leetkob.model_lab_usage) AS "maxLabCalls"
    FROM calls CROSS JOIN reviews
  `);
  const activity = rows[0];
  if (!activity) throw new Error("Model activity snapshot was empty.");
  const samples: [string, string, number | null][] = [
    [
      "calls_15m",
      "Model calls recorded in verdicts completed in the last 15 minutes.",
      activity.calls,
    ],
    [
      "errors_15m",
      "Recorded model provider errors in the last 15 minutes.",
      activity.errors,
    ],
    [
      "timeouts_15m",
      "Recorded model timeouts in the last 15 minutes.",
      activity.timeouts,
    ],
    [
      "latency_p95_seconds_15m",
      "Recorded model call latency p95 in seconds in the last 15 minutes.",
      activity.latencyP95,
    ],
    [
      "unsure_ratio_15m",
      "Share of semantic verdicts marked unsure in the last 15 minutes.",
      activity.reviewCount ? activity.unsureCount / activity.reviewCount : null,
    ],
    [
      "input_tokens_15m",
      "Recorded provider input tokens in the last 15 minutes.",
      activity.inputTokens,
    ],
    [
      "output_tokens_15m",
      "Recorded provider output tokens in the last 15 minutes.",
      activity.outputTokens,
    ],
    [
      "calls_with_token_counts_15m",
      "Recorded calls with both token counts in the last 15 minutes.",
      activity.callsWithTokens,
    ],
    [
      "highest_lab_calls",
      "Highest number of model reservations in any single lab.",
      activity.maxLabCalls,
    ],
    [
      "lab_call_limit",
      "Configured per-lab call allowance.",
      Number.isInteger(callLimit) && callLimit >= 1 && callLimit <= 10000
        ? callLimit
        : null,
    ],
  ];
  return samples.flatMap(([suffix, help, value]) => {
    if (value === null) return [];
    const name = `leetkob_model_${suffix}`;
    return [
      `# HELP ${name} ${help}`,
      `# TYPE ${name} gauge`,
      `${name} ${value}`,
    ];
  });
}
