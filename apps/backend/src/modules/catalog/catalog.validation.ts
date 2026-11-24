import type { LabFilters } from "./catalog.types.js";

export function validCatalogId(value: string, kind: "class" | "lab") {
  return new RegExp(`^${kind}-[a-z0-9][a-z0-9-]{0,59}$`).test(value);
}

export function parseCatalogQuery(
  rawUrl: string,
  kind: "classes" | "labs",
  detail: boolean,
  role: "ta" | "student",
): LabFilters {
  const query = new URL(rawUrl, "http://localhost").searchParams;
  if (rawUrl.includes("?") && !query.size) throw new Error("Empty query.");
  const allowed = detail
    ? []
    : kind === "classes"
      ? ["after"]
      : ["after", "classId", "mine"];
  for (const key of query.keys()) {
    if (!allowed.includes(key) || query.getAll(key).length !== 1)
      throw new Error("Invalid query parameter.");
  }
  const filters: LabFilters = {};
  const after = query.get("after");
  if (after !== null) {
    if (!validCatalogId(after, kind === "classes" ? "class" : "lab"))
      throw new Error("Invalid cursor.");
    filters.after = after;
  }
  const classId = query.get("classId");
  if (classId !== null) {
    if (!validCatalogId(classId, "class")) throw new Error("Invalid class ID.");
    filters.classId = classId;
  }
  if (query.has("mine")) {
    if (role !== "ta" || query.get("mine") !== "1")
      throw new Error("Invalid mine filter.");
    filters.mine = true;
  }
  return filters;
}
