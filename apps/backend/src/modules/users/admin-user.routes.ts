import { Router, type RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import { problem } from "../../shared/http/problem.js";
import {
  AdminUserError,
  AdminUserValidationError,
} from "./admin-user.types.js";
import {
  parseAdminUsersQuery,
  validateCreateUserBody,
  validateLockBody,
  validateUserIdParam,
} from "./admin-user.validation.js";

export function createAdminUserRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });

  const store = () => {
    if (!dependencies.adminUserStore) {
      throw new AdminUserError("service-unavailable");
    }
    return dependencies.adminUserStore;
  };

  const handler =
    (work: RequestHandler): RequestHandler =>
    async (req, res, next) => {
      try {
        await work(req, res, next);
      } catch (error) {
        if (error instanceof AdminUserValidationError) {
          problem(res, req.path, "invalid-request", error.message);
        } else if (error instanceof AdminUserError) {
          problem(res, req.path, error.code, error.message);
        } else {
          next(error);
        }
      }
    };

  const authenticate: RequestHandler = handler(async (req, res, next) => {
    const bearer = /^Bearer ([^\s]+)$/i.exec(req.get("Authorization") ?? "");
    const principal = bearer
      ? await dependencies.authenticate(bearer[1])
      : undefined;
    if (!principal) {
      problem(
        res,
        req.path,
        "unauthenticated",
        "A valid bearer token is required.",
      );
      return;
    }
    if (principal.role !== "admin" || !principal.userId) {
      throw new AdminUserError("forbidden");
    }
    res.locals.actorId = principal.userId;
    next();
  });

  for (const [path, methods] of [
    [/^\/admin\/users$/, ["GET", "POST"]],
    [/^\/admin\/users\/[^/]+\/lock$/, ["PATCH"]],
  ] as const) {
    router.all(
      path,
      (req, res, next) => {
        res.set("Cache-Control", "no-store");
        if (!(methods as readonly string[]).includes(req.method)) {
          problem(
            res,
            req.path,
            "method-not-allowed",
            "Unsupported method for this endpoint.",
            methods.join(", "),
          );
          return;
        }
        next();
      },
      authenticate,
    );
  }

  router.get(
    "/admin/users",
    handler(async (req, res) => {
      const query = parseAdminUsersQuery(req.originalUrl);
      const result = await store().listUsers(res.locals.actorId, query);
      res.json(result);
    }),
  );

  router.post(
    "/admin/users",
    boundedJsonBody(8192),
    handler(async (req, res) => {
      const input = validateCreateUserBody(req.body);
      const created = await store().createUser(res.locals.actorId, input);
      res.status(201).json(created);
    }),
  );

  router.patch(
    "/admin/users/:userId/lock",
    boundedJsonBody(4096),
    handler(async (req, res) => {
      const userId = validateUserIdParam(String(req.params.userId ?? ""));
      const locked = validateLockBody(req.body);
      const updated = await store().setUserLocked(
        res.locals.actorId,
        userId,
        locked,
      );
      res.json(updated);
    }),
  );

  return router;
}
