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
      request.path.startsWith("/classes/") ||
        request.path.startsWith("/admin/classes/")
        ? "classId must be a valid encoded identifier."
        : "labId must be a valid encoded identifier.",
    );
    return;
  }
  problem(response, "/", "internal-error", "An unexpected error occurred.");
};
