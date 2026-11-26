import type { RequestHandler } from "express";
import { problem } from "../../shared/http/problem.js";
import {
  AccountLockedError,
  AuthenticationError,
  LoginRateError,
  type AuthService,
} from "./auth.service.js";
import { bearerToken, loginInput, refreshInput } from "./auth.validation.js";

export function loginController(auth: AuthService): RequestHandler {
  return async (request, response, next) => {
    const input = loginInput(request.body);
    if (!input) {
      problem(
        response,
        request.path,
        "invalid-request",
        "Provide only a valid email and a password of at most 1024 bytes.",
      );
      return;
    }
    try {
      const result = await auth.login(
        input.email,
        input.password,
        request.ip ?? "unknown",
      );
      response.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      if (error instanceof AuthenticationError)
        problem(response, request.path, "unauthenticated", error.message);
      else if (error instanceof AccountLockedError)
        problem(response, request.path, "forbidden", error.message);
      else if (error instanceof LoginRateError) {
        response.set("Retry-After", "60");
        problem(response, request.path, "too-many-requests", error.message);
      } else next(error);
    }
  };
}

export function meController(auth: AuthService): RequestHandler {
  return async (request, response) => {
    const token = bearerToken(request.get("Authorization"));
    const user = token ? await auth.authenticate(token) : undefined;
    if (!user) {
      problem(
        response,
        request.path,
        "unauthenticated",
        "A valid bearer token is required.",
      );
      return;
    }
    response.set("Cache-Control", "no-store").json(user);
  };
}

export function refreshController(auth: AuthService): RequestHandler {
  return async (request, response, next) => {
    const input = refreshInput(request.body);
    if (!input) {
      problem(
        response,
        request.path,
        "invalid-request",
        "Provide only a valid refreshToken.",
      );
      return;
    }
    try {
      const result = await auth.refresh(input.refreshToken);
      response.set("Cache-Control", "no-store").json(result);
    } catch (error) {
      if (error instanceof AuthenticationError)
        problem(
          response,
          request.path,
          "unauthenticated",
          "Invalid or expired refresh token.",
        );
      else next(error);
    }
  };
}

export function logoutController(auth: AuthService): RequestHandler {
  return async (request, response, next) => {
    const token = bearerToken(request.get("Authorization"));
    try {
      if (!token) throw new AuthenticationError();
      await auth.logout(token);
      response.set("Cache-Control", "no-store").status(204).end();
    } catch (error) {
      if (error instanceof AuthenticationError)
        problem(
          response,
          request.path,
          "unauthenticated",
          "A valid bearer token is required.",
        );
      else next(error);
    }
  };
}
