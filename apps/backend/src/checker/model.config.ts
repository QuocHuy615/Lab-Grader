// Header-safe shape only. Google, not this validator, authenticates the key.
// Authorization keys may contain dots; do not assume the older standard format.
export function validGeminiKey(key: string) {
  return /^[A-Za-z0-9._-]{8,512}$/.test(key);
}

export function validCkeyModel(model: string) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(
    model,
  );
}

export interface ModelConfig {
  off: boolean;
  provider: "gemini" | "ckey";
  timeoutMs: number;
  labCallLimit: number;
  key: string | undefined;
  model: string | undefined;
}

export function modelConfig(env: NodeJS.ProcessEnv): ModelConfig {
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
  const provider = env.MODEL_PROVIDER ?? "gemini";
  if (provider !== "gemini" && provider !== "ckey")
    throw new Error("MODEL_PROVIDER must be gemini or ckey.");
  const key = provider === "ckey" ? env.CKEY_API_KEY : env.GEMINI_API_KEY;
  const model = provider === "ckey" ? env.CKEY_MODEL : env.GEMINI_MODEL;
  if (
    off === "0" &&
    (!key ||
      !validGeminiKey(key) ||
      !model ||
      !(provider === "ckey"
        ? validCkeyModel(model)
        : /^gemini-[A-Za-z0-9._-]{1,100}$/.test(model)))
  )
    throw new Error(
      provider === "ckey"
        ? "CKEY key and owner/model ID are required in live mode."
        : "Gemini key and model are required in live mode.",
    );
  return { off: off === "1", provider, timeoutMs, labCallLimit, key, model };
}
