import type { RequestHandler } from "express";
import type { AuthLocals } from "../auth/auth.types.js";
import { problem } from "../../shared/http/problem.js";
import type { ReviewRepository } from "./review.repository.js";
import { getReviewQueue } from "./review.service.js";
import { validateReviewQueueQuery } from "./review.validation.js";
import type { TaReviewStore } from "./ta-review.types.js";

export function reviewQueue(
  repository: ReviewRepository,
  store?: TaReviewStore,
): RequestHandler<
  { labId: string },
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
> {
  return async (request, response) => {
    const { labId } = request.params;
    const validation = validateReviewQueueQuery(labId, request.originalUrl);
    if (!validation.ok) {
      problem(response, request.path, "invalid-request", validation.detail);
      return;
    }
    if (store && response.locals.principal.userId) {
      const data = await store.list(
        labId,
        response.locals.principal.userId,
        validation.query,
      );
      response.set("Cache-Control", "no-store").json(data);
      return;
    }
    const result = getReviewQueue(
      repository,
      response.locals.principal,
      labId,
      validation.query,
    );
    if (!result.ok) {
      problem(
        response,
        request.path,
        result.reason,
        result.reason === "not-found"
          ? "Lab not found."
          : "Only an assigned TA may access this queue.",
      );
      return;
    }
    response.set("Cache-Control", "no-store").json(result.data);
  };
}
