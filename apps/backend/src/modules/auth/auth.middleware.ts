import type { RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { problem } from "../../shared/http/problem.js";

export function authenticateTa(
  authenticate: AppDependencies["authenticate"],
  forbiddenDetail = "Only an assigned TA may access this queue.",
): RequestHandler {
  return async (request, response, next) => {
    const authorization = request.get("Authorization");
    const bearer = authorization && /^Bearer ([^\s]+)$/i.exec(authorization);
    const principal = bearer ? await authenticate(bearer[1]) : undefined;
    if (!principal) {
      problem(
        response,
        request.path,
        "unauthenticated",
        "A valid bearer token is required.",
      );
      return;
    }
    if (principal.role !== "ta") {
      problem(response, request.path, "forbidden", forbiddenDetail);
      return;
    }
    response.locals.principal = principal;
    next();
  };
}
