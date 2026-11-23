// Header-safe shape only. Google, not this validator, authenticates the key.
// Authorization keys may contain dots; do not assume the older standard format.
export function validGeminiKey(key: string) {
  return /^[A-Za-z0-9._-]{8,512}$/.test(key);
}
export function modelConfig(env: NodeJS.ProcessEnv) {
  const off = env.MODEL_OFF ?? "1";
  if (off !== "0" && off !== "1") throw new Error("MODEL_OFF must be 0 or 1.");
  const timeoutMs = Number(env.MODEL_TIMEOUT_MS ?? 15000);
  const labCallLimit = Number(env.MODEL_LAB_CALL_LIMIT ?? 200);
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 60000 ||
    !Number.isInteger(labCallLimit) ||
    labCallLimit < 1 ||
    labCallLimit > 10000
  )
    throw new Error("Invalid model limits.");
  const key = env.GEMINI_API_KEY;
  const model = env.GEMINI_MODEL;
  if (
    off === "0" &&
    (!key ||
      !validGeminiKey(key) ||
      !model ||
      !/^gemini-[A-Za-z0-9._-]{1,100}$/.test(model))
  )
    throw new Error("Gemini key and model are required in live mode.");
  return { off: off === "1", timeoutMs, labCallLimit, key, model };
}
