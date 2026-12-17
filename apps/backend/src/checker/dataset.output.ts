import { link, lstat, open, realpath, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import type { checkDataset } from "./dataset.runner.js";

export async function outputPaths(data: string, predictions: string) {
  const root = await realpath(data);
  const requested = resolve(predictions);
  const parent = await realpath(dirname(requested));
  const target = join(parent, basename(requested));
  const fromRoot = relative(root, target);
  if (
    !fromRoot ||
    (!isAbsolute(fromRoot) &&
      fromRoot !== ".." &&
      !fromRoot.startsWith(`..${sep}`))
  )
    throw new Error("Output must be outside the dataset.");
  const paths = [target, `${target}.calls.jsonl`, `${target}.report.json`];
  for (const path of paths) {
    try {
      await lstat(path);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
      )
        continue;
      throw error;
    }
    throw new Error("Checker output already exists.");
  }
  return paths;
}

export async function writeDatasetOutput(
  paths: string[],
  result: Awaited<ReturnType<typeof checkDataset>>,
  signal: AbortSignal,
) {
  const jsonl = (rows: unknown[]) =>
    rows.map((r) => JSON.stringify(r) + "\n").join("");
  const contents = [
    jsonl(result.predictions),
    jsonl(result.calls),
    JSON.stringify(result.report, null, 2) + "\n",
  ];
  const temporary: string[] = [];
  const published: string[] = [];
  try {
    for (let i = 0; i < paths.length; i++) {
      signal.throwIfAborted();
      const temp = `${paths[i]}.${randomUUID()}.tmp`;
      const file = await open(temp, "wx", 0o600);
      temporary.push(temp);
      try {
        await file.writeFile(contents[i]!);
      } finally {
        await file.close();
      }
    }
    // Publish predictions last. link is exclusive, unlike rename on Unix.
    for (const i of [1, 2, 0]) {
      signal.throwIfAborted();
      await link(temporary[i]!, paths[i]!);
      published.push(paths[i]!);
    }
    signal.throwIfAborted();
  } catch (error) {
    await Promise.all(published.map((path) => unlink(path)));
    throw error;
  } finally {
    await Promise.all(temporary.map((path) => unlink(path)));
  }
}
