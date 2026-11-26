import { API_ROUTE } from "@/constants";
import type {
  CatalogPage,
  LabDetail,
  LabSummary,
} from "@/features/catalog/types";
import type { CreateLabBody, CreatedLab } from "@/features/labs/types";
import axiosInstance from "@/services";

export function getLabs(
  options?: { classId?: string; mine?: boolean; after?: string },
  signal?: AbortSignal,
): Promise<CatalogPage<LabSummary>> {
  const path = options?.classId
    ? `${API_ROUTE.CLASSES.DETAIL.API}/${encodeURIComponent(options.classId)}${API_ROUTE.LABS.LIST.API}`
    : API_ROUTE.LABS.LIST.API;
  const params: Record<string, string> = {};
  if (options?.mine) params.mine = "1";
  if (options?.after) params.after = options.after;
  return axiosInstance.get<CatalogPage<LabSummary>, CatalogPage<LabSummary>>(
    path,
    {
      params: Object.keys(params).length ? params : undefined,
      signal,
    },
  );
}

export function getLabDetail(
  labId: string,
  signal?: AbortSignal,
): Promise<LabDetail> {
  return axiosInstance.get<LabDetail, LabDetail>(
    `${API_ROUTE.LABS.DETAIL.API}/${encodeURIComponent(labId)}`,
    { signal },
  );
}

export function createLab(
  classId: string,
  body: CreateLabBody,
): Promise<CreatedLab> {
  return axiosInstance.post<CreatedLab, CreatedLab>(
    `${API_ROUTE.CLASSES.DETAIL.API}/${encodeURIComponent(classId)}${API_ROUTE.LABS.CREATE.API}`,
    body,
  );
}
