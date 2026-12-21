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
import { createAdminUserRouter } from "./modules/users/admin-user.routes.js";
import { createAppealRouter } from "./modules/appeals/appeal.routes.js";

export function createApp(dependencies: AppDependencies) {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  app.enable("case sensitive routing");
  app.enable("strict routing");
  if (dependencies.observeHttp) app.use(dependencies.observeHttp);
  const allowedOrigins = (
    dependencies.frontendUrl ??
    process.env.FRONTEND_URL ??
    "http://127.0.0.1:5173"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use((request, response, next) => {
    const origin = request.get("Origin");
    if (origin && allowedOrigins.includes(origin)) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
      response.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type",
      );
      response.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      );
    }
    if (
      request.method === "OPTIONS" &&
      origin &&
      allowedOrigins.includes(origin)
    ) {
      response.status(204).end();
      return;
    }
    next();
  });
  app.all("/version", (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      problem(
        response,
        request.path,
        "method-not-allowed",
        "Use GET or HEAD for this endpoint.",
        "GET, HEAD",
      );
      return;
    }
    if (request.originalUrl.includes("?")) {
      problem(
        response,
        request.path,
        "invalid-request",
        "The version endpoint does not accept query strings.",
      );
      return;
    }
    const commit = dependencies.buildCommit;
    if (!commit || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit)) {
      problem(
        response,
        request.path,
        "service-unavailable",
        "No build commit was recorded.",
      );
      return;
    }
    response.set("Cache-Control", "no-store").json({ commit });
  });
  app.use(createAuthRouter(dependencies));
  app.use(createCatalogRouter(dependencies));
  app.use(createClassStudentRouter(dependencies));
  app.use(createAdminClassRouter(dependencies));
  app.use(createAdminUserRouter(dependencies));
  app.use(createReviewRouter(dependencies));
  app.use(createLabRouter(dependencies));
  app.use(createAppealRouter(dependencies));
  app.use(createSubmissionRouter(dependencies));
  app.use((request, response) => {
    problem(response, request.path, "not-found", "Route not found.");
  });
  app.use(handleError);
  return app;
}
