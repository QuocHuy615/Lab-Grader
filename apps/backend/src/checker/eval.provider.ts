import { createGeminiProvider } from "./gemini.provider.js";

export function createEvalProvider(
  options: Parameters<typeof createGeminiProvider>[0],
  onBlocked?: (status: number) => void,
) {
  let blocked: number | undefined;
  const request = options.fetch ?? fetch;
  const provider = createGeminiProvider({
    ...options,
    fetch: async (url, init) => {
      const response = await request(url, init);
      if ([400, 401, 403, 404, 410, 422, 429].includes(response.status)) {
        blocked = response.status;
        onBlocked?.(blocked);
      }
      return response;
    },
  });
  return {
    provider,
    canCall: () => blocked === undefined,
    blockedStatus: () => blocked,
  };
}
