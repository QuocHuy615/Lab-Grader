import type { RequestHandler, Response } from "express";
import type { AuthLocals } from "../auth/auth.types.js";
import { problem } from "../../shared/http/problem.js";
import { SpanKind } from "@opentelemetry/api";
import type { SubmissionTelemetry } from "../../observability/submission-telemetry.js";
import { SubmissionError } from "./submission.types.js";
import {
  SubmissionUnavailableError,
  type SubmissionService,
} from "./submission.service.js";
import {
  SubmissionValidationError,
  validateSubmissionBody,
  validateSubmissionHistoryQuery,
  validateSubmissionPath,
} from "./submission.validation.js";

type Handler = RequestHandler<
  Record<string, string>,
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

function knownError(error: unknown, response: Response, path: string) {
  if (error instanceof SubmissionError)
    problem(response, path, error.code, error.message);
  else if (error instanceof SubmissionValidationError)
    problem(response, path, "invalid-request", error.message);
  else if (error instanceof SubmissionUnavailableError)
    problem(response, path, "service-unavailable", error.message);
  else return false;
  return true;
}

export function authorizeSubmission(service: SubmissionService): Handler {
  return async (request, response, next) => {
    try {
      validateSubmissionPath(request.params.labId, request.originalUrl, "lab");
      await service.authorize(request.params.labId, response.locals.principal);
      next();
    } catch (error) {
      if (!knownError(error, response, request.path)) next(error);
    }
  };
}

export function enqueueSubmission(
  service: SubmissionService,
  clock: () => Date,
  telemetry?: SubmissionTelemetry,
): Handler {
  return async (request, response, next) => {
    try {
      const body = validateSubmissionBody(request.body);
      const receivedAt = clock();
      const enqueue = async () => {
        const receipt = await service.enqueue(
          request.params.labId,
          response.locals.principal,
          body,
          receivedAt,
          telemetry?.queueTraceparent(),
        );
        telemetry?.setSubmissionId(receipt.submissionId);
        return receipt;
      };
      const receipt = telemetry
        ? await telemetry.measure("queue.enqueue", enqueue, {
            kind: SpanKind.PRODUCER,
          })
        : await enqueue();
      response
        .set("Cache-Control", "no-store")
        .set("Location", `/submissions/${receipt.submissionId}`)
        .status(202)
        .json(receipt);
    } catch (error) {
      if (!knownError(error, response, request.path)) next(error);
    }
  };
}

export function observeSubmission(
  telemetry: SubmissionTelemetry,
): RequestHandler {
  return (_request, response, next) => {
    const request = telemetry.start("submission.http", {
      kind: SpanKind.SERVER,
    });
    response.once("finish", () => {
      const statusCode = response.statusCode;
      const outcome =
        statusCode >= 500
          ? "error"
          : statusCode >= 400
            ? "rejected"
            : "accepted";
      request.finish({ statusCode, outcome });
    });
    response.once("close", () => request.finish({ outcome: "aborted" }));
    request.run(next);
  };
}

export function readSubmission(service: SubmissionService): Handler {
  return async (request, response, next) => {
    try {
      validateSubmissionPath(
        request.params.submissionId,
        request.originalUrl,
        "sub",
      );
      const receipt = await service.getOwn(
        request.params.submissionId,
        response.locals.principal,
      );
      response.set("Cache-Control", "no-store").json(receipt);
    } catch (error) {
      if (!knownError(error, response, request.path)) next(error);
    }
  };
}

export function listSubmissions(
  service: SubmissionService,
  clock: () => Date,
): Handler {
  return async (request, response, next) => {
    try {
      const filters = validateSubmissionHistoryQuery(request.originalUrl);
      const page = await service.listOwn(
        response.locals.principal,
        filters,
        clock(),
      );
      response.set("Cache-Control", "no-store").json(page);
    } catch (error) {
      if (!knownError(error, response, request.path)) next(error);
    }
  };
}
