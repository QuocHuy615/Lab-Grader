import type { RequestHandler, Response } from "express";
import type { AuthLocals } from "../auth/auth.types.js";
import { problem } from "../../shared/http/problem.js";
import {
  ClassStudentError,
  ClassStudentValidationError,
} from "./class-student.types.js";
import {
  classStudentPath,
  enrollmentInput,
} from "./class-student.validation.js";
import type { ClassStudentService } from "./class-student.service.js";

type Handler = RequestHandler<
  { classId: string },
  unknown,
  unknown,
  Record<string, unknown>,
  AuthLocals & { after?: string }
>;

function known(error: unknown, response: Response, path: string) {
  if (error instanceof ClassStudentValidationError) {
    problem(response, path, "invalid-request", error.message);
    return true;
  }
  if (error instanceof ClassStudentError) {
    problem(
      response,
      path,
      error.code === "class-not-found" || error.code === "student-not-found"
        ? "not-found"
        : error.code,
      error.message,
    );
    return true;
  }
  return false;
}

export function authorizeClassStudents(service: ClassStudentService): Handler {
  return async (request, response, next) => {
    try {
      const actorId = response.locals.principal.userId;
      if (!actorId) throw new ClassStudentError("forbidden");
      response.locals.after = classStudentPath(
        request.params.classId,
        request.originalUrl,
        request.method,
      );
      await service.assertCanManage(request.params.classId, actorId);
      next();
    } catch (error) {
      if (!known(error, response, request.path)) next(error);
    }
  };
}

export function listClassStudents(service: ClassStudentService): Handler {
  return async (request, response, next) => {
    try {
      const result = await service.list(
        request.params.classId,
        response.locals.principal.userId!,
        response.locals.after,
      );
      response.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      if (!known(error, response, request.path)) next(error);
    }
  };
}

export function addClassStudent(service: ClassStudentService): Handler {
  return async (request, response, next) => {
    try {
      const email = enrollmentInput(request.body);
      const result = await service.add(
        request.params.classId,
        response.locals.principal.userId!,
        email,
      );
      response
        .set("Cache-Control", "no-store")
        .status(result.added ? 201 : 200)
        .json(result);
    } catch (error) {
      if (!known(error, response, request.path)) next(error);
    }
  };
}
