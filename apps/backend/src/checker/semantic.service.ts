import type { HardRuleReport } from "./hard-rules.js";
import { isBanConstraint } from "./hard-rules.js";
import { unsure, validateModelDecision } from "./semantic.validation.js";
import { ModelProviderError } from "./model.error.js";
import type { SubmissionTelemetry } from "../observability/submission-telemetry.js";
import type {
  ModelMetadata,
  ModelProvider,
  ModelRequest,
  ModelCallLog,
  SemanticContext,
  SemanticDecision,
  SemanticReport,
  SemanticReason,
} from "./semantic.types.js";

export function privateInput(text: string, identities: readonly string[]) {
  return (
    identities.some(
      (id) => id.length >= 3 && text.toLowerCase().includes(id.toLowerCase()),
    ) || /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text)
  );
}

function metadata(value: Partial<ModelMetadata> | undefined): ModelMetadata {
  const str = (v: unknown) =>
    typeof v === "string" && /^[A-Za-z0-9_.:/-]{1,200}$/.test(v) ? v : null;
  const tokens = (v: unknown) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 10000000
      ? v
      : null;
  return {
    requestId: str(value?.requestId),
    model: str(value?.model),
    inputTokens: tokens(value?.inputTokens),
    outputTokens: tokens(value?.outputTokens),
  };
}

interface SemanticRequestOptions {
  timeoutMs: number;
  reserve: () => Promise<boolean>;
  provider: ModelProvider;
  telemetry?: SubmissionTelemetry;
  estimateCallVnd?: (
    inputTokens: number | null,
    outputTokens: number | null,
  ) => number | undefined;
}

export function createSemanticRequestChecker(options: SemanticRequestOptions) {
  if (
    !Number.isInteger(options.timeoutMs) ||
    options.timeoutMs < 1 ||
    options.timeoutMs > 60000
  )
    throw new RangeError("Invalid model timeout.");
  return async (
    input: ModelRequest,
    source: string,
    signal: AbortSignal,
    stage?: "verification",
  ): Promise<{ decision: SemanticDecision; call?: ModelCallLog }> => {
    const { constraintId } = input.constraint;
    signal.throwIfAborted();
    if (!(await options.reserve()))
      return { decision: unsure(constraintId, "call-limit") };
    signal.throwIfAborted();
    const clean = input.code.map(({ text }) => text).join("\n");

    const controller = new AbortController();
    const execution = AbortSignal.any([signal, controller.signal]);
    const start = performance.now();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);
    let removeListener = () => {};
    const cancelled = new Promise<never>((_resolve, reject) => {
      const abort = () => reject(new Error("Model call cancelled."));
      execution.addEventListener("abort", abort, { once: true });
      removeListener = () => execution.removeEventListener("abort", abort);
    });
    let meta: ModelMetadata = metadata(undefined);
    let decision: SemanticDecision | undefined;
    const span = options.telemetry?.start("model.call");
    const callProvider = () => options.provider(input, execution, stage);
    try {
      const response = await Promise.race([
        Promise.resolve().then(() =>
          span ? span.run(callProvider) : callProvider(),
        ),
        cancelled,
      ]);
      meta = metadata(response.metadata);
      signal.throwIfAborted();
      decision = timedOut
        ? unsure(constraintId, "timeout")
        : validateModelDecision(response.value, constraintId, source, clean);
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof ModelProviderError) meta = metadata(error.metadata);
      decision = unsure(constraintId, timedOut ? "timeout" : "provider-error");
    } finally {
      clearTimeout(timer);
      removeListener();
      span?.finish({
        outcome: decision?.reason ?? "cancelled",
        stage: stage ?? "proposal",
        model: meta.model ?? undefined,
        inputTokens: meta.inputTokens ?? undefined,
        outputTokens: meta.outputTokens ?? undefined,
        estimatedCostVnd: options.estimateCallVnd?.(
          meta.inputTokens,
          meta.outputTokens,
        ),
      });
    }
    return {
      decision,
      call: {
        constraintId,
        input,
        metadata: meta,
        elapsedMs: Math.max(0, Math.ceil(performance.now() - start)),
        outcome: decision.reason,
      },
    };
  };
}

export function createSemanticChecker(
  options: SemanticRequestOptions & {
    off: boolean;
    prepare: (
      source: string,
      signal: AbortSignal,
    ) => Promise<{ code: string } | undefined>;
  },
) {
  const checkRequest = createSemanticRequestChecker(options);
  return async (
    context: SemanticContext,
    hard: HardRuleReport,
    signal: AbortSignal,
  ): Promise<SemanticReport> => {
    signal.throwIfAborted();
    const constraints = hard.semantic.map((id) => {
      const c = context.constraints.find((c) => c.constraintId === id);
      if (!c || isBanConstraint(c.text))
        throw new Error("Invalid semantic constraint selection.");
      return c;
    });
    if (new Set(hard.semantic).size !== hard.semantic.length)
      throw new Error("Invalid semantic constraint selection.");
    const report: SemanticReport = { decisions: [], calls: [] };
    if (!constraints.length) return report;
    const allUnsure = (reason: SemanticReason) => ({
      decisions: constraints.map((c) => unsure(c.constraintId, reason)),
      calls: [],
    });
    if (options.off) return allUnsure("model-off");
    const prepared = await options.prepare(context.source, signal);
    signal.throwIfAborted();
    if (
      !prepared ||
      typeof prepared.code !== "string" ||
      Buffer.byteLength(prepared.code) > 65536 ||
      prepared.code.split(/\r\n|\n|\r/).length !==
        context.source.split(/\r\n|\n|\r/).length
    )
      return allUnsure("preparation-failed");
    if (
      privateInput(
        JSON.stringify({
          statement: context.statement,
          code: prepared.code,
          constraints,
        }),
        context.identities,
      )
    )
      return allUnsure("privacy-blocked");
    const code = prepared.code
      .split(/\r\n|\n|\r/)
      .map((text, i) => ({ line: i + 1, text }));
    for (const constraint of constraints) {
      const input: ModelRequest = {
        statement: context.statement,
        constraint: { ...constraint },
        code,
      };
      const { decision, call } = await checkRequest(
        input,
        context.source,
        signal,
      );
      report.decisions.push(decision);
      if (call) report.calls.push(call);
    }
    return report;
  };
}
