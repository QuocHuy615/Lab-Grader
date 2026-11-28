import { json, type RequestHandler } from "express";
import { problem } from "./problem.js";

export function boundedJsonBody(limit: number): RequestHandler {
  const parser = json({
    limit,
    inflate: false,
    type: () => true,
    verify: (_request, _response, buffer) => {
      new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    },
  });
  return (request, response, next) => {
    const type = request.get("Content-Type") ?? "";
    const encoding = request.get("Content-Encoding") ?? "identity";
    if (
      !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(
        type,
      ) ||
      encoding.trim().toLowerCase() !== "identity"
    ) {
      problem(
        response,
        request.path,
        "unsupported-media-type",
        "Use uncompressed application/json with UTF-8 encoding.",
      );
      return;
    }
    parser(request, response, (error?: unknown) => {
      if (!error) {
        next();
        return;
      }
      const kind =
        error instanceof Error && "type" in error ? error.type : undefined;
      if (kind === "entity.too.large")
        problem(
          response,
          request.path,
          "payload-too-large",
          `Request body exceeds ${limit} bytes.`,
        );
      else if (
        [
          "entity.parse.failed",
          "entity.verify.failed",
          "request.aborted",
          "request.size.invalid",
        ].includes(String(kind))
      )
        problem(
          response,
          request.path,
          "invalid-request",
          "Request body must be valid UTF-8 JSON.",
        );
      else next(error);
    });
  };
}
