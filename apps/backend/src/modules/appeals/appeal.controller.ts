import type { RequestHandler } from "express";
import type { AppealStore } from "./appeal.types.js";
import type { AuthLocals } from "../auth/auth.types.js";
import { problem } from "../../shared/http/problem.js";
import {
  SubmissionValidationError,
  validateSubmissionPath,
} from "../submissions/submission.validation.js";
import { validateAppealBody } from "./appeal.validation.js";

type Handler = RequestHandler<
  { submissionId: string },
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

const failureDetails = {
  "not-found": "Submission or published deduction not found.",
  forbidden:
    "Your current role or class membership does not allow this appeal.",
  conflict: "This deduction cannot be appealed at this time.",
};

export function readAppealHistory(store: AppealStore | undefined): Handler {
  return async (req, res, next) => {
    const actorId = res.locals.principal.userId;
    if (!actorId) {
      problem(res, req.path, "forbidden", "A student user ID is required.");
      return;
    }
    try {
      const { submissionId } = req.params;
      validateSubmissionPath(submissionId, req.originalUrl, "sub");
      if (!store) {
        problem(
          res,
          req.path,
          "service-unavailable",
          "Appeal storage is unavailable.",
        );
        return;
      }
      const result = await store.listForStudent({ submissionId, actorId });
      if (result.kind !== "listed") {
        problem(res, req.path, result.kind, failureDetails[result.kind]);
        return;
      }
      res.set("Cache-Control", "no-store").json({ items: result.items });
    } catch (error) {
      if (error instanceof SubmissionValidationError) {
        problem(res, req.path, "invalid-request", error.message);
        return;
      }
      next(error);
    }
  };
}

export function submitAppeal(
  store: AppealStore | undefined,
  clock: () => Date,
): Handler {
  return async (req, res, next) => {
    const actorId = res.locals.principal.userId;

    if (!actorId) {
      problem(res, req.path, "forbidden", "A student user ID is required.");
      return;
    }

    try {
      const { submissionId } = req.params;
      validateSubmissionPath(submissionId, req.originalUrl, "sub");

      const { constraintId, explanation } = validateAppealBody(req.body);

      if (!store) {
        problem(
          res,
          req.path,
          "service-unavailable",
          "Appeal storage is unavailable.",
        );
        return;
      }

      const result = await store.create({
        submissionId,
        constraintId,
        explanation,
        actorId,
        receivedAt: clock(),
      });

      if (result.kind !== "created") {
        problem(res, req.path, result.kind, failureDetails[result.kind]);
        return;
      }

      const appeal = result.appeal;
      const responseBody = {
        appealId: appeal.appealId,
        submissionId: appeal.submissionId,
        constraintId: appeal.constraintId,
        explanation: appeal.explanation,
        status: appeal.status,
        createdAt: appeal.createdAt,
      };

      res.set("Cache-Control", "no-store");
      res.status(201).json(responseBody);
    } catch (error) {
      if (error instanceof SubmissionValidationError) {
        problem(res, req.path, "invalid-request", error.message);
        return;
      }

      next(error);
    }
  };
}
