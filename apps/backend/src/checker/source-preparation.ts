import { createSandboxPolicy } from "../judge/sandbox.policy.js";
import type { SandboxPolicy } from "../judge/sandbox.types.js";
import { exactObject } from "./semantic.types.js";

interface SourceDriver {
  create(policy: SandboxPolicy, signal: AbortSignal): Promise<void>;
  analyze(
    policy: SandboxPolicy,
    source: string,
    signal: AbortSignal,
    mode: "comments",
  ): Promise<unknown>;
  remove(name: string): Promise<void>;
}

export function createSourcePreparer(driver: SourceDriver, imageId: string) {
  return async (
    source: string,
    signal: AbortSignal,
  ): Promise<{ code: string } | undefined> => {
    signal.throwIfAborted();
    const policy = createSandboxPolicy(imageId, "compile", {
      cpuTimeSeconds: 1,
      memoryLimitMb: 64,
    });
    try {
      await driver.create(policy, signal);
      const result = await driver.analyze(policy, source, signal, "comments");
      signal.throwIfAborted();
      if (!exactObject(result, ["code"]) || typeof result.code !== "string")
        return undefined;
      return { code: result.code };
    } finally {
      await driver.remove(policy.name);
    }
  };
}
