import type { ErrorRequestHandler } from "express";
import { problem } from "./problem.js";

export const handleError: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error instanceof URIError && "status" in error && error.status === 400) {
    problem(
      response,
      request.path,
      "invalid-request",
      "labId must be a valid encoded identifier.",
    );
    return;
  }
  problem(response, "/", "internal-error", "An unexpected error occurred.");
};
