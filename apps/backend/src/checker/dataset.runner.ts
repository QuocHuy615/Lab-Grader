import type { DatasetSolution } from "./dataset.js";
import type { ConstraintText, HardRuleReport } from "./hard-rules.js";
import { validateConstraintCheck } from "./hard-rules.validation.js";
import {
  createSemanticChecker,
  createSemanticRequestChecker,
} from "./semantic.service.js";
import type { ModelCallLog, ModelProvider } from "./semantic.types.js";
import { setTimeout as delay } from "node:timers/promises";

export interface Prediction {
  solution: string;
  constraint: string;
  verdict: "pass" | "violation" | "unsure";
  evidence: { line: number; text: string }[];
}

type DatasetCall = ModelCallLog & { stage?: "verification" };

export async function checkDataset(
  solutions: readonly DatasetSolution[],
  options: {
    off: boolean;
    timeoutMs: number;
    labCallLimit: number;
    requestIntervalMs?: number;
    canCall?: () => boolean;
    onProgress?: (progress: {
      solutions: number;
      pairs: number;
      calls: number;
      responsesWithRequestId: number;
      outcomes: Record<string, number>;
    }) => void;
    provider: ModelProvider;
    hardCheck: (
      source: string,
      constraints: readonly ConstraintText[],
      signal: AbortSignal,
    ) => Promise<HardRuleReport>;
    prepare: (
      source: string,
      signal: AbortSignal,
    ) => Promise<{ code: string } | undefined>;
    signal: AbortSignal;
  },
) {
  const predictions: Prediction[] = [];
  const calls: (DatasetCall & { solution: string; costUsd: null })[] = [];
  const decisions: { solution: string; constraint: string; reason: string }[] =
    [];
  const usage = new Map<string, number>();
  const interval = options.requestIntervalMs ?? 0;
  let lastAttempt: number | undefined;
  let completed = 0;
  let responsesWithRequestId = 0;
  const outcomes: Record<string, number> = {};
  if (!Number.isInteger(interval) || interval < 0 || interval > 60000)
    throw new Error("Invalid checker request interval.");
  if (!Number.isInteger(options.labCallLimit) || options.labCallLimit < 1)
    throw new Error("Invalid checker call limit.");
  for (const item of solutions) {
    options.signal.throwIfAborted();
    const hard = await options.hardCheck(
      item.source,
      item.constraints,
      options.signal,
    );
    const problem = item.solution.split("/")[0]!;
    const modelOptions = {
      ...options,
      reserve: async () => {
        const count = usage.get(problem) ?? 0;
        if (count >= options.labCallLimit || options.canCall?.() === false)
          return false;
        // Reservation precedes the semantic service's per-call timeout. Pacing
        // must not consume that timeout or open a connection when model-off.
        const wait =
          lastAttempt === undefined
            ? 0
            : interval - (performance.now() - lastAttempt);
        if (wait > 0) await delay(wait, undefined, { signal: options.signal });
        options.signal.throwIfAborted();
        lastAttempt = performance.now();
        usage.set(problem, count + 1);
        return true;
      },
    };
    const semantic = await createSemanticChecker(modelOptions)(
      { ...item, identities: [] },
      hard,
      options.signal,
    );
    const check = validateConstraintCheck(
      {
        constraints: item.constraints,
        report: hard,
        semantic: { statement: item.statement, report: semantic },
      },
      item.source,
      item.constraints,
    );
    const checkedSemantic = check.semantic!.report;
    const combined = [...check.report.decisions, ...checkedSemantic.decisions];
    const solutionCalls: DatasetCall[] = [...checkedSemantic.calls];
    const verify = createSemanticRequestChecker(modelOptions);
    for (const constraint of item.constraints) {
      const result = combined.find(
        (d) => d.constraintId === constraint.constraintId,
      );
      if (!result) throw new Error("Incomplete checker result.");
      let { verdict, evidence } = result;
      let reason: string = result.reason;
      if (verdict === "violation" && reason === "model-decision") {
        const initial = checkedSemantic.calls.find(
          (call) => call.constraintId === constraint.constraintId,
        );
        if (!initial) throw new Error("Missing semantic violation call.");
        const { decision, call } = await verify(
          initial.input,
          item.source,
          options.signal,
          "verification",
        );
        if (call) solutionCalls.push({ ...call, stage: "verification" });
        verdict = decision.verdict === "violation" ? "violation" : "unsure";
        evidence = verdict === "violation" ? decision.evidence : [];
        reason =
          decision.verdict === "pass"
            ? "verification-disagreement"
            : decision.reason;
      }
      predictions.push({
        solution: item.solution,
        constraint: constraint.constraintId,
        verdict,
        evidence,
      });
      decisions.push({
        solution: item.solution,
        constraint: constraint.constraintId,
        reason,
      });
    }
    calls.push(
      ...solutionCalls.map((call) => ({
        ...call,
        solution: item.solution,
        costUsd: null,
      })),
    );
    for (const call of solutionCalls) {
      if (call.metadata.requestId) responsesWithRequestId++;
      outcomes[call.outcome] = (outcomes[call.outcome] ?? 0) + 1;
    }
    completed++;
    options.onProgress?.({
      solutions: completed,
      pairs: predictions.length,
      calls: calls.length,
      responsesWithRequestId,
      outcomes: { ...outcomes },
    });
  }
  options.signal.throwIfAborted();
  return {
    predictions,
    calls,
    report: {
      modelOff: options.off,
      solutions: solutions.length,
      pairs: predictions.length,
      calls: calls.length,
      decisions,
    },
  };
}
