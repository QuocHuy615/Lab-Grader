import { Router, type RequestHandler, type ErrorRequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { reviewQueue } from "./review.controller.js";
import { createReviewRepository } from "./review.repository.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import { ReviewError } from "./ta-review.types.js";
import { validateReviewQueueQuery } from "./review.validation.js";
import {
  validateReviewPath,
  validateReviewDecision,
} from "./ta-review.validation.js";

export function createReviewRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  // No param decoding here: retain PA2 authentication-before-validation ordering.
  router.all(
    /^\/labs\/[^/]+\/review-queue$/,
    (request, response, next) => {
      if (request.method !== "GET") {
        problem(
          response,
          request.path,
          "method-not-allowed",
          "Use GET for this endpoint.",
        );
        return;
      }
      next();
    },
    authenticateTa(dependencies.authenticate),
  );
  router.get(
    "/labs/:labId/review-queue",
    reviewQueue(
      createReviewRepository(dependencies.labs, dependencies.reviews),
      dependencies.reviewStore,
    ),
  );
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
      return authenticateTa(dependencies.authenticate)(request, response, next);
    };
  const access: RequestHandler = async (request, response, next) => {
    const { labId, reviewId } = request.params;
    validateReviewPath(String(labId), String(reviewId), request.originalUrl);
    const principal = response.locals.principal;
    if (!principal.userId) throw new ReviewError("forbidden");
    if (!dependencies.reviewStore) throw new ReviewError("not-found");
    await dependencies.reviewStore.assertAccess(
      String(labId),
      principal.userId,
    );
    next();
  };
  router.all(/^\/labs\/[^/]+\/reviews$/, guard("GET"));
  router.get("/labs/:labId/reviews", async (request, response) => {
    const validation = validateReviewQueueQuery(
      String(request.params.labId),
      request.originalUrl,
    );
    if (!validation.ok) {
      problem(response, request.path, "invalid-request", validation.detail);
      return;
    }
    if (!response.locals.principal.userId) throw new ReviewError("forbidden");
    if (!dependencies.reviewStore) throw new ReviewError("not-found");
    const data = await dependencies.reviewStore.listAll(
      String(request.params.labId),
      response.locals.principal.userId,
      validation.query,
    );
    response.set("Cache-Control", "no-store").json(data);
  });
  router.all(/^\/labs\/[^/]+\/reviews\/[^/]+$/, guard("GET"));
  router.get(
    "/labs/:labId/reviews/:reviewId",
    access,
    async (request, response) => {
      const detail = await dependencies.reviewStore!.detail(
        String(request.params.labId),
        String(request.params.reviewId),
        response.locals.principal.userId,
      );
      response.set("Cache-Control", "no-store").json(detail);
    },
  );
  router.all(/^\/labs\/[^/]+\/reviews\/[^/]+\/decisions$/, guard("POST"));
  router.post(
    "/labs/:labId/reviews/:reviewId/decisions",
    access,
    boundedJsonBody(131072),
    async (request, response) => {
      const input = validateReviewDecision(request.body);
      const detail = await dependencies.reviewStore!.decide(
        String(request.params.labId),
        String(request.params.reviewId),
        response.locals.principal.userId,
        input,
      );
      response.set("Cache-Control", "no-store").json(detail);
    },
  );
  router.all(/^\/labs\/[^/]+\/publish$/, guard("POST"));
  router.post("/labs/:labId/publish", async (request, response) => {
    const labId = String(request.params.labId ?? "");
    if (!/^lab-[a-z0-9][a-z0-9-]{0,59}$/.test(labId)) {
      throw new ReviewError("not-found");
    }
    if (
      [...new URL(request.originalUrl, "http://localhost").searchParams.keys()]
        .length
    ) {
      throw new ReviewError("invalid-request");
    }
    const principal = response.locals.principal;
    if (!principal.userId) throw new ReviewError("forbidden");
    if (!dependencies.reviewStore?.publish) throw new ReviewError("not-found");
    const result = await dependencies.reviewStore.publish(
      labId,
      principal.userId,
    );
    response.set("Cache-Control", "no-store").json(result);
  });
  const errors: ErrorRequestHandler = (error, request, response, next) => {
    if (error instanceof ReviewError)
      problem(response, request.path, error.code, error.message);
    else next(error);
  };
  router.use(errors);
  return router;
}
