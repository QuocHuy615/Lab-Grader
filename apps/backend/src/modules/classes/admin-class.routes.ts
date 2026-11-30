import { Router, type RequestHandler } from "express";
import type { AppDependencies } from "../../app.types.js";
import { problem } from "../../shared/http/problem.js";
import { boundedJsonBody } from "../../shared/http/json.middleware.js";
import {
  AdminClassError,
  AdminClassValidationError,
  type AssignedTa,
} from "./admin-class.types.js";
import {
  adminClassQuery,
  createClassInput,
  taAssignmentInput,
} from "./admin-class.validation.js";

const publicTa = (ta: AssignedTa) => ({
  userId: ta.userId,
  email: ta.email,
  ...(ta.userCode !== undefined ? { userCode: ta.userCode } : {}),
  ...(ta.fullName !== undefined ? { fullName: ta.fullName } : {}),
  assignedAt: ta.assignedAt,
});
export function createAdminClassRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  const store = () => {
    if (!dependencies.adminClassStore)
      throw new AdminClassError("service-unavailable");
    return dependencies.adminClassStore;
  };
  const handler =
    (work: RequestHandler): RequestHandler =>
    async (req, res, next) => {
      try {
        await work(req, res, next);
      } catch (error) {
        if (error instanceof AdminClassValidationError)
          problem(res, req.path, "invalid-request", error.message);
        else if (error instanceof AdminClassError)
          problem(res, req.path, error.code, error.message);
        else next(error);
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
    if (principal.role !== "admin" || !principal.userId)
      throw new AdminClassError("forbidden");
    res.locals.actorId = principal.userId;
    next();
  });
  const authorize: RequestHandler = handler(async (req, res, next) => {
    res.locals.after = adminClassQuery(
      req.originalUrl,
      req.method,
      req.params.classId as string | undefined,
      req.route.path === "/admin/classes/:classId",
    );
    await store().assertCanManage(
      res.locals.actorId,
      req.params.classId as string | undefined,
    );
    next();
  });
  for (const [path, methods] of [
    [/^\/admin\/classes$/, ["GET", "POST"]],
    [/^\/admin\/classes\/[^/]+$/, ["GET"]],
    [/^\/admin\/classes\/[^/]+\/tas$/, ["GET", "POST"]],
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
    "/admin/classes/:classId",
    authorize,
    handler(async (req, res) => {
      const c = await store().getClass(
        res.locals.actorId,
        req.params.classId as string,
      );
      res.json({ classId: c.classId, name: c.name, taCount: c.taCount });
    }),
  );
  router.get(
    "/admin/classes",
    authorize,
    handler(async (_req, res) => {
      const page = await store().listClasses(
        res.locals.actorId,
        res.locals.after,
      );
      res.json({
        items: page.items.map((c) => ({
          classId: c.classId,
          name: c.name,
          taCount: c.taCount,
        })),
        nextCursor: page.nextCursor,
      });
    }),
  );
  router.post(
    "/admin/classes",
    authorize,
    boundedJsonBody(8192),
    handler(async (req, res) => {
      const created = await store().createClass(
        res.locals.actorId,
        createClassInput(req.body),
      );
      res.status(201).json({
        classId: created.classId,
        name: created.name,
        taCount: created.taCount,
      });
    }),
  );
  router.get(
    "/admin/classes/:classId/tas",
    authorize,
    handler(async (req, res) => {
      const page = await store().listTas(
        res.locals.actorId,
        req.params.classId as string,
        res.locals.after,
      );
      res.json({
        items: page.items.map(publicTa),
        nextCursor: page.nextCursor,
      });
    }),
  );
  router.post(
    "/admin/classes/:classId/tas",
    authorize,
    boundedJsonBody(8192),
    handler(async (req, res) => {
      const result = await store().assignTa(
        res.locals.actorId,
        req.params.classId as string,
        taAssignmentInput(req.body),
      );
      res.status(result.added ? 201 : 200).json({
        classId: result.classId,
        ta: publicTa(result.ta),
        added: result.added,
      });
    }),
  );
  return router;
}
