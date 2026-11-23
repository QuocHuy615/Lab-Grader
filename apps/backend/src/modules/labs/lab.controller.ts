import type { RequestHandler, Response } from "express";
import type { AuthLocals } from "../auth/auth.types.js";
import { problem } from "../../shared/http/problem.js";
import { LabCreationError } from "./lab.repository.js";
import type { LabService } from "./lab.service.js";
import {
  LabValidationError,
  validateCreateLabBody,
  validateCreateLabPath,
} from "./lab.validation.js";

type LabHandler = RequestHandler<
  { classId: string },
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals
>;

function sendKnownError(
  error: unknown,
  response: Response,
  path: string,
): boolean {
  if (error instanceof LabValidationError) {
    problem(response, path, "invalid-request", error.message);
    return true;
  }
  if (error instanceof LabCreationError) {
    problem(
      response,
      path,
      error.code === "class-not-found" ? "not-found" : "forbidden",
      error.message,
    );
    return true;
  }
  return false;
}

export function authorizeLabCreation(service: LabService): LabHandler {
  return async (request, response, next) => {
    try {
      validateCreateLabPath(request.params.classId, request.originalUrl);
      await service.assertCanCreate(
        request.params.classId,
        response.locals.principal,
      );
      next();
    } catch (error) {
      if (!sendKnownError(error, response, request.path)) next(error);
    }
  };
}

export function createLabController(
  service: LabService,
  clock: () => Date,
): LabHandler {
  return async (request, response, next) => {
    try {
      const now = clock();
      const body = validateCreateLabBody(request.body, now);
      const lab = await service.create(
        request.params.classId,
        response.locals.principal,
        body,
        now,
      );
      response.set("Cache-Control", "no-store").status(201).json(lab);
    } catch (error) {
      if (!sendKnownError(error, response, request.path)) next(error);
    }
  };
}
