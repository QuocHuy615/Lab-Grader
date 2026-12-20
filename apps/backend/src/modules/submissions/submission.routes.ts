import { Router, type RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import { problem } from "../../shared/http/problem.js";
import {
  readAppealHistory,
  submitAppeal,
} from "../appeals/appeal.controller.js";
import {
  authorizeSubmission,
  enqueueSubmission,
  listSubmissions,
  observeSubmission,
  readSubmission,
} from "./submission.controller.js";
import { createSubmissionService } from "./submission.service.js";

export function createSubmissionRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  const service = createSubmissionService(dependencies.submissionStore);
  const clock = dependencies.now ?? (() => new Date());

  const guard =
    (method: "GET" | "POST"): RequestHandler =>
    async (request, response, next) => {
      if (request.method !== method) {
        problem(
          response,
          request.path,
          "method-not-allowed",
          `Use ${method} for this endpoint.`,
          method,
        );
        return;
      }

      const match = /^Bearer ([^\s]+)$/i.exec(
        request.get("Authorization") ?? "",
      );
      const principal = match
        ? await dependencies.authenticate(match[1])
        : undefined;

      if (!principal) {
        problem(
          response,
          request.path,
          "unauthenticated",
          "A valid bearer token is required.",
        );
        return;
      }

      if (principal.role !== "student" || !principal.userId) {
        problem(
          response,
          request.path,
          "forbidden",
          "Only an authenticated student may use this endpoint.",
        );
        return;
      }

      response.locals.principal = principal;
      next();
    };

  const submissionPath = /^\/labs\/[^/]+\/submissions$/;
  const telemetry = dependencies.submissionTelemetry;
  if (telemetry) router.post(submissionPath, observeSubmission(telemetry));
  router.all(submissionPath, guard("POST"));
  router.post(
    "/labs/:labId/submissions",
    authorizeSubmission(service),
    boundedJsonBody(524_288),
    enqueueSubmission(service, clock, telemetry),
  );

  router.all("/submissions", guard("GET"));
  router.get("/submissions", listSubmissions(service, clock));

  router.all(/^\/submissions\/[^/]+$/, guard("GET"));
  router.get("/submissions/:submissionId", readSubmission(service));

  router.all(/^\/submissions\/[^/]+\/appeals$/, guard("POST"));
  router.post(
    "/submissions/:submissionId/appeals",
    boundedJsonBody(16_384),
    submitAppeal(dependencies.appealStore, clock),
  );
  router.all(/^\/submissions\/[^/]+\/appeals\/history$/, guard("GET"));
  router.get(
    "/submissions/:submissionId/appeals/history",
    readAppealHistory(dependencies.appealStore),
  );

  return router;
}
