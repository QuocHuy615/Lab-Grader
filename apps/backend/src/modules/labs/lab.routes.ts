import { json, Router, type RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { authorizeLabCreation, createLabController } from "./lab.controller.js";
import { createLabService } from "./lab.service.js";

const jsonParser = json({
  limit: 4_194_304,
  inflate: false,
  type: () => true,
  verify: (_request, _response, buffer) => {
    new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  },
});

const parseLabBody: RequestHandler = (request, response, next) => {
  const contentType = request.get("Content-Type") ?? "";
  const encoding = request.get("Content-Encoding") ?? "identity";
  if (
    !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(
      contentType,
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
  jsonParser(request, response, (error?: unknown) => {
    if (!error) {
      next();
      return;
    }
    const type =
      error instanceof Error && "type" in error ? error.type : undefined;
    if (type === "entity.too.large") {
      problem(
        response,
        request.path,
        "payload-too-large",
        "Request body exceeds 4 MiB.",
      );
    } else if (
      [
        "entity.parse.failed",
        "entity.verify.failed",
        "request.aborted",
        "request.size.invalid",
      ].includes(String(type))
    ) {
      problem(
        response,
        request.path,
        "invalid-request",
        "Request body must be valid UTF-8 JSON.",
      );
    } else {
      next(error);
    }
  });
};

export function createLabRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  const service = createLabService(dependencies.labStore);
  router.all(
    /^\/classes\/[^/]+\/labs$/,
    (request, response, next) => {
      if (request.method !== "POST") {
        problem(
          response,
          request.path,
          "method-not-allowed",
          "Use POST for this endpoint.",
          "POST",
        );
        return;
      }
      next();
    },
    authenticateTa(
      dependencies.authenticate,
      "Only an assigned TA may create a lab in this class.",
    ),
  );
  // Authentication precedes decoding; authorization precedes JSON parsing.
  router.post(
    "/classes/:classId/labs",
    authorizeLabCreation(service),
    parseLabBody,
    createLabController(service, dependencies.now ?? (() => new Date())),
  );
  return router;
}
