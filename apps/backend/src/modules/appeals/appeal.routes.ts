import { Router, type ErrorRequestHandler, type RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import {
  SubmissionValidationError,
  validateSubmissionPath,
} from "../submissions/submission.validation.js";
import {
  validateAppealCursor,
  validateAppealDecision,
  validateAppealId,
} from "./appeal.validation.js";

function requireMethod(method: "GET" | "POST"): RequestHandler {
  return (request, response, next) => {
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
    next();
  };
}

export function createAppealRouter(dependencies: AppDependencies): Router {
  const router = Router({ caseSensitive: true, strict: true });
  const store = dependencies.appealStore;
  const now = dependencies.now ?? (() => new Date());
  const authenticate = authenticateTa(
    dependencies.authenticate,
    "Only an assigned TA may access lab appeals.",
  );
  const requireActor: RequestHandler = (request, response, next) => {
    if (!response.locals.principal.userId) {
      problem(response, request.path, "forbidden", "A TA user ID is required.");
      return;
    }
    next();
  };

  router.all(
    /^\/labs\/[^/]+\/appeals$/,
    requireMethod("GET"),
    authenticate,
    requireActor,
  );
  router.get("/labs/:labId/appeals", async (request, response) => {
    const { labId } = request.params;
    validateSubmissionPath(labId, request.path, "lab");
    const after = validateAppealCursor(request.originalUrl);
    if (!store) {
      problem(
        response,
        request.path,
        "service-unavailable",
        "Appeal storage is unavailable.",
      );
      return;
    }
    const result = await store.listForLab({
      labId,
      actorId: response.locals.principal.userId,
      after,
    });
    if (result.kind !== "listed") {
      problem(
        response,
        request.path,
        result.kind,
        "Lab appeals are unavailable to this TA.",
      );
      return;
    }
    response.set("Cache-Control", "no-store").json({
      items: result.items,
      nextCursor: result.nextCursor,
    });
  });

  router.all(
    /^\/labs\/[^/]+\/appeals\/[^/]+\/decision$/,
    requireMethod("POST"),
    authenticate,
    requireActor,
  );
  router.post<{ labId: string; appealId: string }>(
    "/labs/:labId/appeals/:appealId/decision",
    boundedJsonBody(16_384),
    async (request, response) => {
      const { labId, appealId } = request.params;
      validateSubmissionPath(labId, request.originalUrl, "lab");
      validateAppealId(appealId);
      const { decision, reason } = validateAppealDecision(request.body);
      if (!store) {
        problem(
          response,
          request.path,
          "service-unavailable",
          "Appeal storage is unavailable.",
        );
        return;
      }
      const result = await store.decide({
        labId,
        appealId,
        actorId: response.locals.principal.userId,
        decision,
        reason,
        decidedAt: now(),
      });
      if (result.kind !== "decided") {
        const detail =
          result.kind === "conflict"
            ? "The appeal is already decided or its deduction is no longer active."
            : "This appeal is unavailable to this TA.";
        problem(response, request.path, result.kind, detail);
        return;
      }
      response.set("Cache-Control", "no-store").json(result.appeal);
    },
  );
  const handleValidationError: ErrorRequestHandler = (
    error,
    request,
    response,
    next,
  ) => {
    if (error instanceof SubmissionValidationError) {
      problem(response, request.path, "invalid-request", error.message);
      return;
    }
    next(error);
  };
  router.use(handleValidationError);
  return router;
}
