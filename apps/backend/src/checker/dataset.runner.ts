import type { DatasetSolution } from "./dataset.js";
import type { ConstraintText, HardRuleReport } from "./hard-rules.js";
import { validateConstraintCheck } from "./hard-rules.validation.js";
import { createSemanticChecker } from "./semantic.service.js";
import type { ModelCallLog, ModelProvider } from "./semantic.types.js";

export interface Prediction {
  solution: string;
  constraint: string;
  verdict: "pass" | "violation" | "unsure";
  evidence: { line: number; text: string }[];
}
export async function checkDataset(
  solutions: readonly DatasetSolution[],
  options: {
    off: boolean;
    timeoutMs: number;
    labCallLimit: number;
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
  const calls: (ModelCallLog & { solution: string; costUsd: null })[] = [];
  const decisions: { solution: string; constraint: string; reason: string }[] =
    [];
  const usage = new Map<string, number>();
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
    const semantic = await createSemanticChecker({
      ...options,
      reserve: async () => {
        const count = usage.get(problem) ?? 0;
        if (count >= options.labCallLimit) return false;
        usage.set(problem, count + 1);
        return true;
      },
    })({ ...item, identities: [] }, hard, options.signal);
    validateConstraintCheck(
      {
        constraints: item.constraints,
        report: hard,
        semantic: { statement: item.statement, report: semantic },
      },
      item.source,
      item.constraints,
    );
    const combined = [...hard.decisions, ...semantic.decisions];
    for (const constraint of item.constraints) {
      const result = combined.find(
        (d) => d.constraintId === constraint.constraintId,
      );
      if (!result) throw new Error("Incomplete checker result.");
      predictions.push({
        solution: item.solution,
        constraint: constraint.constraintId,
        verdict: result.verdict,
        evidence: result.evidence,
      });
      decisions.push({
        solution: item.solution,
        constraint: constraint.constraintId,
        reason: result.reason,
      });
    }
    calls.push(
      ...semantic.calls.map((call) => ({
        ...call,
        solution: item.solution,
        costUsd: null,
      })),
    );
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
