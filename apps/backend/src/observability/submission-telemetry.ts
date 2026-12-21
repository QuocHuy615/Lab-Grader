import { AsyncLocalStorage } from "node:async_hooks";
import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  defaultTextMapGetter,
  defaultTextMapSetter,
  trace,
  type Span,
} from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  TracerProvider,
  BatchSpanProcessor,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace";

interface Correlation {
  submissionId?: string;
  jobId?: string;
  attempt?: number;
}

interface Details {
  outcome?: string;
  statusCode?: number;
  queueAgeMs?: number;
  failureReason?: string;
  verdict?: string;
  stage?: "proposal" | "verification";
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostVnd?: number;
}

interface Scope {
  span: Span;
  correlation: Correlation;
  details: Details;
}

const propagation = new W3CTraceContextPropagator();

export function createSubmissionTelemetry(
  service: "api" | "worker",
  options: {
    processors?: SpanProcessor[];
    writeLog?: (line: string) => void;
  } = {},
) {
  const serviceName = `leetkob-${service}`;
  const processors =
    options.processors ??
    (process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ||
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT
      ? [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })]
      : []);
  const provider = new TracerProvider({
    resource: resourceFromAttributes({ "service.name": serviceName }),
    spanProcessors: processors,
  });
  const tracer = provider.getTracer("leetkob.submissions");
  const active = new AsyncLocalStorage<Scope>();
  const writeLog = options.writeLog ?? ((line) => console.log(line));

  function start(
    event: string,
    settings: {
      kind?: SpanKind;
      traceparent?: string;
      correlation?: Correlation;
    } = {},
  ) {
    const parent = active.getStore();
    const parentContext = settings.traceparent
      ? propagation.extract(
          ROOT_CONTEXT,
          { traceparent: settings.traceparent },
          defaultTextMapGetter,
        )
      : parent
        ? trace.setSpan(ROOT_CONTEXT, parent.span)
        : ROOT_CONTEXT;
    const startedAt = performance.now();
    const span = tracer.startSpan(
      event,
      { kind: settings.kind },
      parentContext,
    );
    const correlation = settings.correlation ?? parent?.correlation ?? {};
    const details: Details = {};
    let finished = false;

    return {
      run: <T>(operation: () => T) =>
        active.run({ span, correlation, details }, operation),
      finish(final: Details = {}) {
        if (finished) return;
        finished = true;
        const fields = { ...correlation, ...details, ...final };
        const failed = [
          "error",
          "retry",
          "lost",
          "timeout",
          "provider-error",
        ].includes(fields.outcome ?? "");
        if (failed) span.setStatus({ code: SpanStatusCode.ERROR });
        span.setAttributes(fields);
        span.end();
        const { traceId, spanId } = span.spanContext();
        const line = JSON.stringify({
          timestamp: new Date().toISOString(),
          level: failed ? "warn" : "info",
          service: serviceName,
          event,
          traceId,
          spanId,
          parentSpanId: trace.getSpanContext(parentContext)?.spanId,
          durationMs: Math.round(performance.now() - startedAt),
          ...fields,
        });
        try {
          writeLog(line);
        } catch {
          // A logging sink failure must not change the request or job result.
        }
      },
    };
  }

  async function measure<T>(
    event: string,
    operation: () => Promise<T>,
    settings?: Parameters<typeof start>[1],
  ): Promise<T> {
    const step = start(event, settings);
    try {
      const result = await step.run(operation);
      step.finish();
      return result;
    } catch (error) {
      step.finish({ outcome: "error" });
      throw error;
    }
  }

  return {
    start,
    measure,
    record(details: Details) {
      const scope = active.getStore();
      if (scope) Object.assign(scope.details, details);
    },
    setSubmissionId(submissionId: string) {
      const scope = active.getStore();
      if (scope) scope.correlation.submissionId = submissionId;
    },
    queueTraceparent(): string | undefined {
      const span = active.getStore()?.span;
      if (!span) return undefined;
      const carrier: { traceparent?: string } = {};
      propagation.inject(
        trace.setSpan(ROOT_CONTEXT, span),
        carrier,
        defaultTextMapSetter,
      );
      return carrier.traceparent;
    },
    shutdown: () => provider.shutdown(),
  };
}

export type SubmissionTelemetry = ReturnType<typeof createSubmissionTelemetry>;

export function measureSubmissionStep<T>(
  telemetry: SubmissionTelemetry | undefined,
  event: string,
  operation: () => Promise<T>,
): Promise<T> {
  return telemetry ? telemetry.measure(event, operation) : operation();
}
