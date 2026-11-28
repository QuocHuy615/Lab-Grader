import { Router } from "express";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import type { AppDependencies } from "../../app.types.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { authorizeLabCreation, createLabController } from "./lab.controller.js";
import { createLabService } from "./lab.service.js";

const parseLabBody = boundedJsonBody(4_194_304);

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
