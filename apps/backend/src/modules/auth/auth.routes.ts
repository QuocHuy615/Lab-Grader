import { Router } from "express";
import type { AppDependencies } from "../../app.types.js";
import { problem } from "../../shared/http/problem.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import {
  loginController,
  logoutController,
  meController,
  refreshController,
} from "./auth.controller.js";

export function createAuthRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  const methods: Record<string, string> = {
    "/auth/login": "POST",
    "/auth/refresh-token": "POST",
    "/auth/logout": "POST",
    "/auth/me": "GET",
  };
  router.all(
    /^\/auth\/(login|refresh-token|logout|me)$/,
    (request, response, next) => {
      const method = methods[request.path];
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
      if (
        [
          ...new URL(
            request.originalUrl,
            "http://localhost",
          ).searchParams.keys(),
        ].length
      ) {
        problem(
          response,
          request.path,
          "invalid-request",
          "Query parameters are not accepted.",
        );
        return;
      }
      if (!dependencies.auth) {
        problem(
          response,
          request.path,
          "service-unavailable",
          "Authentication is not configured.",
        );
        return;
      }
      next();
    },
  );
  if (dependencies.auth) {
    router.post(
      "/auth/login",
      boundedJsonBody(8192),
      loginController(dependencies.auth),
    );
    router.post(
      "/auth/refresh-token",
      boundedJsonBody(8192),
      refreshController(dependencies.auth),
    );
    router.get("/auth/me", meController(dependencies.auth));
    router.post("/auth/logout", logoutController(dependencies.auth));
  }
  return router;
}
