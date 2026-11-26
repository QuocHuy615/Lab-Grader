import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { repositoryRoot } from "./paths.js";

const backendRoot = new URL("../../", import.meta.url);

export function loadRootEnv(includeDatabase = false) {
  const candidates = [
    new URL(".env", backendRoot),
    new URL(".env", repositoryRoot),
    ...(includeDatabase ? [new URL(".env.database", repositoryRoot)] : []),
  ];
  for (const target of candidates) {
    try {
      loadEnvFile(fileURLToPath(target));
    } catch (error) {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ))
        throw error;
    }
  }
}

function positiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadJwtConfigFromEnv() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) return undefined;
  return {
    secret,
    refreshSecret: process.env.JWT_REFRESH_SECRET?.trim() || secret,
    accessExpiresInSeconds: positiveIntEnv(
      "JWT_ACCESS_EXPIRES_IN_SECONDS",
      900,
    ),
    refreshExpiresInSeconds: positiveIntEnv(
      "JWT_REFRESH_EXPIRES_IN_SECONDS",
      604_800,
    ),
  };
}
