import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { repositoryRoot } from "./paths.js";

export function loadRootEnv(includeDatabase = false) {
  for (const name of includeDatabase ? [".env", ".env.database"] : [".env"]) {
    try {
      loadEnvFile(fileURLToPath(new URL(name, repositoryRoot)));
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
