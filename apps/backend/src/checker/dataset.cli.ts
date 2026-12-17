import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { checkerArgs, checkerUsage } from "./dataset.args.js";
import { loadDataset } from "./dataset.js";
import { checkDataset } from "./dataset.runner.js";
import { outputPaths, writeDatasetOutput } from "./dataset.output.js";
import { modelConfig } from "./model.config.js";
import { createEvalProvider } from "./eval.provider.js";
import { createHardRuleChecker } from "./hard-rules.service.js";
import { createSourcePreparer } from "./source-preparation.js";
import { checkHardRules, isBanConstraint } from "./hard-rules.js";
import { createDockerSandboxDriver } from "../judge/docker.driver.js";
import { analyzeOffline } from "./offline.analyzer.js";
import type { ModelProvider } from "./semantic.types.js";

async function main() {
  const args = checkerArgs(process.argv.slice(2));
  if (!args) {
    console.log(checkerUsage);
    return;
  }
  const config = modelConfig(process.env);
  const marker = "/usr/local/lib/leetkob-offline-checker";
  const offlineImage = process.platform === "linux" && existsSync(marker);
  if (process.env.CHECKER_OFFLINE_IMAGE === "1" && !offlineImage)
    throw new Error("Offline image unavailable.");
  if (offlineImage) {
    if (!config.off || process.platform !== "linux")
      throw new Error("Offline image requires MODEL_OFF=1.");
    if ((await readFile(marker, "utf8")).trim() !== "v1")
      throw new Error("Offline image unavailable.");
    // Even unused credentials must not enter the analysis container.
    if (
      process.env.GEMINI_API_KEY ||
      process.env.CKEY_API_KEY ||
      process.env.MODEL_API_KEY ||
      process.env.DATABASE_URL
    )
      throw new Error("Offline image must not receive credentials.");
  }
  const paths = await outputPaths(args.data, args.predictions);
  const solutions = await loadDataset(args.data);
  const stop = new AbortController();
  const onStop = () => stop.abort();
  process.once("SIGINT", onStop);
  process.once("SIGTERM", onStop);
  const driver = offlineImage ? undefined : createDockerSandboxDriver();
  try {
    const live = config.off
      ? undefined
      : createEvalProvider(
          { provider: config.provider, key: config.key!, model: config.model! },
          (status) =>
            console.log(
              `Checker provider blocked (HTTP ${status}); later semantic pairs will ` +
                "remain unsure/call-limit. Check model availability, request configuration, " +
                "access or quota before rerunning.",
            ),
        );
    const provider: ModelProvider =
      live?.provider ??
      (async () => {
        throw new Error("Model is off.");
      });
    const imageId = driver
      ? await driver.resolveImage(
          process.env.JUDGE_IMAGE ?? "leetkob-judge:cpp17",
        )
      : undefined;
    const result = await checkDataset(solutions, {
      ...config,
      requestIntervalMs: Number(process.env.CHECKER_REQUEST_INTERVAL_MS ?? 0),
      canCall: () => live?.canCall() ?? true,
      onProgress:
        process.env.CHECKER_PROGRESS === "1"
          ? (progress) =>
              console.log(
                `Checker progress: ${progress.solutions}/${solutions.length} solutions, ` +
                  `${progress.pairs} pairs, ${progress.calls} model calls, ` +
                  `${progress.responsesWithRequestId} provider response IDs; ` +
                  `outcomes ${JSON.stringify(progress.outcomes)}.`,
              )
          : undefined,
      signal: stop.signal,
      provider,
      hardCheck: driver
        ? createHardRuleChecker(driver, imageId!)
        : async (source, constraints, signal) =>
            checkHardRules(
              source,
              constraints,
              constraints.some((c) => isBanConstraint(c.text))
                ? await analyzeOffline(source, signal)
                : undefined,
            ),
      prepare: driver
        ? createSourcePreparer(driver, imageId!)
        : async () => {
            throw new Error("Model preparation disabled.");
          },
    });
    // Fail before publishing if sandbox cleanup failed.
    await driver?.close();
    const blockedStatus = live?.blockedStatus() ?? null;
    const output = {
      ...result,
      report: {
        ...result.report,
        provider: config.provider,
        model: config.off ? null : config.model,
        providerBlockedStatus: blockedStatus,
        providerDiagnostics: live?.diagnostics() ?? [],
      },
    };
    await writeDatasetOutput(paths, output, stop.signal);
    console.log(
      `Checker completed: ${result.report.solutions} solutions, ` +
        `${result.report.pairs} pairs, ${result.report.calls} model calls.`,
    );
    if (blockedStatus !== null) process.exitCode = 3;
  } finally {
    await driver?.close();
    process.off("SIGINT", onStop);
    process.off("SIGTERM", onStop);
  }
}
void main().catch(() => {
  console.error(
    `Checker failed. Check dataset, new output paths, Docker/image and explicit model settings. ${checkerUsage}`,
  );
  process.exitCode = 2;
});
