import type { HardRuleReport } from "./hard-rules.js";
import { isBanConstraint } from "./hard-rules.js";
import { unsure, validateModelDecision } from "./semantic.validation.js";
import { ModelProviderError } from "./model.error.js";
import type {
  ModelMetadata,
  ModelProvider,
  ModelRequest,
  SemanticContext,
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
export function createSemanticChecker(options: {
  off: boolean;
  timeoutMs: number;
  prepare: (
    source: string,
    signal: AbortSignal,
  ) => Promise<{ code: string } | undefined>;
  reserve: () => Promise<boolean>;
  provider: ModelProvider;
}) {
  if (
    !Number.isInteger(options.timeoutMs) ||
    options.timeoutMs < 1 ||
    options.timeoutMs > 60000
  )
    throw new RangeError("Invalid model timeout.");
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
      signal.throwIfAborted();
      if (!(await options.reserve())) {
        report.decisions.push(unsure(constraint.constraintId, "call-limit"));
        continue;
      }
      signal.throwIfAborted();
      const input: ModelRequest = {
        statement: context.statement,
        constraint: { ...constraint },
        code,
      };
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
      let decision;
      try {
        const response = await Promise.race([
          Promise.resolve().then(() => options.provider(input, execution)),
          cancelled,
        ]);
        meta = metadata(response.metadata);
        signal.throwIfAborted();
        decision = timedOut
          ? unsure(constraint.constraintId, "timeout")
          : validateModelDecision(
              response.value,
              constraint.constraintId,
              context.source,
              prepared.code,
            );
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof ModelProviderError)
          meta = metadata(error.metadata);
        decision = unsure(
          constraint.constraintId,
          timedOut ? "timeout" : "provider-error",
        );
      } finally {
        clearTimeout(timer);
        removeListener();
      }
      report.decisions.push(decision);
      report.calls.push({
        constraintId: constraint.constraintId,
        input,
        metadata: meta,
        elapsedMs: Math.max(0, Math.ceil(performance.now() - start)),
        outcome: decision.reason,
      });
    }
    return report;
  };
}
