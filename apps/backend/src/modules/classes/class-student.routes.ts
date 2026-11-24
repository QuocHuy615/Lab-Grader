import { Router } from "express";
import type { AppDependencies } from "../../app.types.js";
import { authenticateTa } from "../auth/auth.middleware.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import { problem } from "../../shared/http/problem.js";
import { createClassStudentService } from "./class-student.service.js";
import {
  authorizeClassStudents,
  listClassStudents,
  addClassStudent,
} from "./class-student.controller.js";

export function createClassStudentRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  const service = createClassStudentService(dependencies.classStudentStore);
  router.all(
    /^\/classes\/[^/]+\/students$/,
    (request, response, next) => {
      if (request.method !== "GET" && request.method !== "POST") {
        problem(
          response,
          request.path,
          "method-not-allowed",
          "Use GET or POST for this endpoint.",
          "GET, POST",
        );
        return;
      }
      next();
    },
    authenticateTa(
      dependencies.authenticate,
      "Only an assigned TA may manage class students.",
    ),
  );
  router.get(
    "/classes/:classId/students",
    authorizeClassStudents(service),
    listClassStudents(service),
  );
  router.post(
    "/classes/:classId/students",
    authorizeClassStudents(service),
    boundedJsonBody(8192),
    addClassStudent(service),
  );
  return router;
}
