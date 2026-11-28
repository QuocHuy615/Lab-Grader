import { Router } from "express";
import type { AppDependencies } from "../../app.types.js";
import { problem } from "../../shared/http/problem.js";
import { CatalogError, type CatalogActor } from "./catalog.types.js";
import { parseCatalogQuery, validCatalogId } from "./catalog.validation.js";
import { createCatalogService } from "./catalog.service.js";

export function createCatalogRouter(dependencies: AppDependencies) {
  const router = Router({ caseSensitive: true, strict: true });
  router.all(/^\/(classes|labs)(\/[^/]+)?$/, async (request, response) => {
    if (request.method !== "GET") {
      problem(
        response,
        request.path,
        "method-not-allowed",
        "Use GET for this endpoint.",
      );
      return;
    }
    const bearer = /^Bearer ([^\s]+)$/i.exec(
      request.get("Authorization") ?? "",
    );
    const principal = bearer
      ? await dependencies.authenticate(bearer[1])
      : undefined;
    if (!principal) {
      problem(
        response,
        request.path,
        "unauthenticated",
        "A valid bearer token is required.",
      );
      return;
    }
    if (
      !principal.userId ||
      (principal.role !== "ta" && principal.role !== "student")
    ) {
      problem(
        response,
        request.path,
        "forbidden",
        "Only students and assigned TAs may browse classes and labs.",
      );
      return;
    }
    const [, kind, rawId] = request.path.split("/") as [
      string,
      "classes" | "labs",
      string?,
    ];
    let id: string | undefined;
    let filters;
    try {
      id = rawId === undefined ? undefined : decodeURIComponent(rawId);
      if (
        id !== undefined &&
        !validCatalogId(id, kind === "classes" ? "class" : "lab")
      )
        throw new Error("Invalid ID.");
      filters = parseCatalogQuery(
        request.originalUrl,
        kind,
        id !== undefined,
        principal.role,
      );
    } catch {
      problem(
        response,
        request.path,
        "invalid-request",
        "Invalid catalog identifier or query.",
      );
      return;
    }
    if (!dependencies.catalogStore) {
      problem(
        response,
        request.path,
        "service-unavailable",
        "Catalog persistence is unavailable.",
      );
      return;
    }
    const service = createCatalogService(dependencies.catalogStore);
    const actor: CatalogActor = {
      userId: principal.userId,
      role: principal.role,
      now: (dependencies.now ?? (() => new Date()))(),
    };
    try {
      const data =
        kind === "classes"
          ? id
            ? await service.getClass(actor, id)
            : await service.listClasses(actor, filters.after)
          : id
            ? await service.getLab(actor, id)
            : await service.listLabs(actor, filters);
      response.set("Cache-Control", "no-store").json(data);
    } catch (error) {
      if (error instanceof CatalogError) {
        problem(response, request.path, error.code, error.message);
        return;
      }
      throw error;
    }
  });
  return router;
}
