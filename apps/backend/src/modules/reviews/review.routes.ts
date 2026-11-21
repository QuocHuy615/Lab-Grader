import { Router } from "express";
import type { AppDependencies } from "../../app.types.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { reviewQueue } from "./review.controller.js";
import { createReviewRepository } from "./review.repository.js";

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
    ),
  );
  return router;
}
