import express from "express";
import type { AppDependencies } from "./app.types.js";
import { createReviewRouter } from "./modules/reviews/review.routes.js";
import { createLabRouter } from "./modules/labs/lab.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createSubmissionRouter } from "./modules/submissions/submission.routes.js";
import { problem } from "./shared/http/problem.js";
import { handleError } from "./shared/http/error.middleware.js";
import { createCatalogRouter } from "./modules/catalog/catalog.routes.js";
import { createClassStudentRouter } from "./modules/classes/class-student.routes.js";
import { createAdminClassRouter } from "./modules/classes/admin-class.routes.js";

export function createApp(dependencies: AppDependencies) {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  app.enable("case sensitive routing");
  app.enable("strict routing");
  app.use(createAuthRouter(dependencies));
  app.use(createCatalogRouter(dependencies));
  app.use(createClassStudentRouter(dependencies));
  app.use(createAdminClassRouter(dependencies));
  app.use(createReviewRouter(dependencies));
  app.use(createLabRouter(dependencies));
  app.use(createSubmissionRouter(dependencies));
  app.use((request, response) => {
    problem(response, request.path, "not-found", "Route not found.");
  });
  app.use(handleError);
  return app;
}
