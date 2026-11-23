import { requestJson } from "../../lib/api-client";
import type { CreateLabBody, CreatedLab } from "./types";

export function createLab(classId: string, body: CreateLabBody, token: string) {
  return requestJson<CreatedLab>(
    `/classes/${encodeURIComponent(classId)}/labs`,
    { method: "POST", token, body },
  );
}
