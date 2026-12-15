import { createSandboxPolicy } from "../judge/sandbox.policy.js";
import type { SandboxPolicy } from "../judge/sandbox.types.js";
import {
  checkHardRules,
  isBanConstraint,
  type ConstraintText,
} from "./hard-rules.js";

interface AnalyzerDriver {
  create(policy: SandboxPolicy, signal: AbortSignal): Promise<void>;
  analyze(
    policy: SandboxPolicy,
    source: string,
    signal: AbortSignal,
  ): Promise<unknown>;
  remove(name: string): Promise<void>;
}

export function createHardRuleChecker(driver: AnalyzerDriver, imageId: string) {
  return async (
    source: string,
    constraints: readonly ConstraintText[],
    signal: AbortSignal,
  ) => {
    signal.throwIfAborted();
    if (!constraints.some((c) => isBanConstraint(c.text)))
      return checkHardRules(source, constraints, undefined);
    const policy = createSandboxPolicy(imageId, "compile", {
      cpuTimeSeconds: 1,
      memoryLimitMb: 64,
    });
    let facts: unknown;
    try {
      await driver.create(policy, signal);
      facts = await driver.analyze(policy, source, signal);
      signal.throwIfAborted();
    } finally {
      await driver.remove(policy.name);
    }
    return checkHardRules(source, constraints, facts);
  };
}
