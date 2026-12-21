// CKEY tariff supplied on 2026-12-21 for this exact model. All rates are VND.
export function estimateCkeyCallVnd(
  model: string | undefined,
  inputTokens: number | null,
  outputTokens: number | null,
): number | undefined {
  if (
    model !== "thanhnhan9023/gemini-3.8-flash-high" ||
    inputTokens === null ||
    outputTokens === null
  )
    return undefined;

  return Math.max(26, (inputTokens * 520 + outputTokens * 1300) / 1_000_000);
}
