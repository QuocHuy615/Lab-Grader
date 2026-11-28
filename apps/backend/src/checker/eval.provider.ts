import {
  createModelProvider,
  type ModelProviderOptions,
} from "./model.provider.js";
import {
  safeTransportCode,
  type ProviderDiagnostic,
} from "./provider.diagnostics.js";

export function createEvalProvider(
  options: ModelProviderOptions,
  onBlocked?: (status: number) => void,
) {
  let blocked: number | undefined;
  let requests = 0;
  const diagnostics: ProviderDiagnostic[] = [];
  const request = options.fetch ?? fetch;
  const provider = createModelProvider({
    ...options,
    fetch: async (url, init) => {
      const number = ++requests;
      let response: Response;
      try {
        response = await request(url, init);
      } catch (error) {
        // Cancellation is already represented by the semantic timeout/shutdown
        // guard; do not mislabel it as a transport failure.
        if (!init?.signal?.aborted)
          diagnostics.push({
            request: number,
            httpStatus: null,
            transportCode: safeTransportCode(error),
          });
        throw error;
      }
      diagnostics.push({
        request: number,
        httpStatus: response.status,
        transportCode: null,
      });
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
    diagnostics: () => diagnostics.map((item) => ({ ...item })),
  };
}
