// Never copy raw transport messages, URLs, headers or arbitrary error codes.
const transportCodes = [
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
] as const;

export function safeTransportCode(error: unknown) {
  for (let depth = 0; depth < 3; depth++) {
    if (!error || typeof error !== "object") break;
    const current = error;
    const found = transportCodes.find(
      (code) => "code" in current && current.code === code,
    );
    if (found) return found;
    error = "cause" in error ? error.cause : undefined;
  }
  return "OTHER_TRANSPORT_ERROR" as const;
}

export interface ProviderDiagnostic {
  request: number;
  httpStatus: number | null;
  transportCode: ReturnType<typeof safeTransportCode> | null;
}
