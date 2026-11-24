import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { ConstraintText } from "./hard-rules.js";

export interface DatasetSolution {
  solution: string;
  statement: string;
  source: string;
  constraints: ConstraintText[];
}
export class DatasetError extends Error {
  constructor() {
    super("Invalid checker dataset.");
  }
}
export async function loadDataset(folder: string): Promise<DatasetSolution[]> {
  const invalid = (): never => {
    throw new DatasetError();
  };
  let bytes = 0;
  async function regular(path: string, directory = false) {
    const info = await lstat(path);
    if (directory ? !info.isDirectory() : !info.isFile()) invalid();
    return info;
  }
  async function text(path: string, limit: number) {
    const info = await regular(path);
    if (info.size > limit || (bytes += info.size) > 64 * 1024 * 1024) invalid();
    const buffer = await readFile(path);
    if (buffer.length > limit) invalid();
    const value = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    if (value.includes("\0")) invalid();
    return value;
  }
  try {
    const root = await realpath(folder);
    const problems = join(root, "problems");
    const solutions = join(root, "solutions");
    await regular(problems, true);
    await regular(solutions, true);
    const result: DatasetSolution[] = [];
    let pairs = 0;
    for (const problem of (await readdir(solutions)).sort()) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(problem)) invalid();
      const sources = join(solutions, problem);
      const assignment = join(problems, problem);
      await regular(sources, true);
      await regular(assignment, true);
      const statement = await text(join(assignment, "statement.md"), 131072);
      if (!statement.trim()) invalid();
      const raw: unknown = JSON.parse(
        await text(join(assignment, "constraints.json"), 262144),
      );
      if (!Array.isArray(raw) || !raw.length || raw.length > 100) invalid();
      const seen = new Set<string>();
      const constraints = (raw as unknown[]).map((entry): ConstraintText => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry))
          invalid();
        const c = entry as Record<string, unknown>;
        if (
          typeof c.id !== "string" ||
          !/^[A-Za-z0-9_-]{1,100}$/.test(c.id) ||
          seen.has(c.id) ||
          typeof c.text !== "string" ||
          !c.text.trim() ||
          c.text.length > 10000 ||
          typeof c.deduction !== "number" ||
          !Number.isFinite(c.deduction) ||
          c.deduction < 0 ||
          c.deduction > 10
        )
          invalid();
        seen.add(c.id as string);
        return { constraintId: c.id as string, text: c.text as string };
      });
      const files = (await readdir(sources)).sort();
      if (!files.length) invalid();
      for (const file of files) {
        if (!/^s\d+\.cpp$/.test(file) || result.length >= 1000) invalid();
        const source = await text(join(sources, file), 65536);
        if (!source.trim()) invalid();
        result.push({
          solution: `${problem}/${file.slice(0, -4)}`,
          statement,
          source,
          constraints,
        });
        if ((pairs += constraints.length) > 10000) invalid();
      }
    }
    if (!result.length) invalid();
    return result;
  } catch {
    throw new DatasetError();
  }
}
