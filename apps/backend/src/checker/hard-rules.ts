export interface ConstraintText {
  constraintId: string;
  text: string;
}

export interface SyntaxFacts {
  references: { name: string; line: number; call: boolean }[];
  includes: { name: string; line: number }[];
  uncertainCalls: boolean;
}

export interface HardRuleDecision {
  constraintId: string;
  verdict: "pass" | "violation" | "unsure";
  reason:
    | "no-banned-symbol"
    | "banned-symbol"
    | "analysis-unavailable"
    | "unsupported-ban"
    | "unresolved-call";
  evidence: { line: number; text: string }[];
}

export interface HardRuleReport {
  decisions: HardRuleDecision[];
  semantic: string[];
}
const symbol = /^(?:::)?[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*$/;
function exact(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function validFacts(value: unknown, lines: number): value is SyntaxFacts {
  if (
    !exact(value, ["references", "includes", "uncertainCalls"]) ||
    !Array.isArray(value.references) ||
    !Array.isArray(value.includes) ||
    typeof value.uncertainCalls !== "boolean" ||
    value.references.length > 10000 ||
    value.includes.length > 1000
  )
    return false;
  const line = (v: unknown) =>
    Number.isInteger(v) && Number(v) >= 1 && Number(v) <= lines;
  return (
    value.references.every(
      (r: unknown) =>
        exact(r, ["name", "line", "call"]) &&
        typeof r.name === "string" &&
        r.name.length <= 512 &&
        symbol.test(r.name) &&
        line(r.line) &&
        typeof r.call === "boolean",
    ) &&
    value.includes.every(
      (r: unknown) =>
        exact(r, ["name", "line"]) &&
        typeof r.name === "string" &&
        /^[A-Za-z0-9_./+-]{1,256}$/.test(r.name) &&
        line(r.line),
    )
  );
}

export function isBanConstraint(text: string) {
  return /^Do not (?:use|call)\b/.test(text.trim());
}

export function checkHardRules(
  source: string,
  constraints: readonly ConstraintText[],
  analysis: unknown,
): HardRuleReport {
  const lines = source.split(/\r\n|\n|\r/);
  const facts = validFacts(analysis, lines.length) ? analysis : undefined;
  const report: HardRuleReport = { decisions: [], semantic: [] };
  for (const c of constraints) {
    const text = c.text.trim();
    if (!isBanConstraint(text)) {
      report.semantic.push(c.constraintId);
      continue;
    }
    const names = [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    const supported =
      names.length > 0 &&
      names.every(
        (name) => symbol.test(name) || /^<[A-Za-z0-9_./+-]{1,256}>$/.test(name),
      ) &&
      (text.match(/`/g)?.length ?? 0) === names.length * 2;
    let reason: HardRuleDecision["reason"] = "no-banned-symbol";
    let verdict: HardRuleDecision["verdict"] = "pass";
    const hit = new Set<number>();
    if (!supported) {
      verdict = "unsure";
      reason = "unsupported-ban";
    } else if (!facts) {
      verdict = "unsure";
      reason = "analysis-unavailable";
    } else {
      const callsOnly = text.startsWith("Do not call");
      for (const name of names) {
        if (name.startsWith("<")) {
          for (const entry of facts.includes)
            if (entry.name === name.slice(1, -1)) hit.add(entry.line);
        } else
          for (const entry of facts.references)
            if (
              (entry.name === name.replace(/^::/, "") ||
                (!name.includes("::") &&
                  entry.name.split("::").at(-1) === name)) &&
              (!callsOnly || entry.call)
            )
              hit.add(entry.line);
      }
      if (hit.size) {
        verdict = "violation";
        reason = "banned-symbol";
      } else if (callsOnly && facts.uncertainCalls) {
        verdict = "unsure";
        reason = "unresolved-call";
      }
    }
    report.decisions.push({
      constraintId: c.constraintId,
      verdict,
      reason,
      evidence: [...hit]
        .sort((a, b) => a - b)
        .map((line) => ({ line, text: lines[line - 1]! })),
    });
  }
  return report;
}
