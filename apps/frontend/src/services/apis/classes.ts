import { API_ROUTE } from "@/constants";
import type { CatalogPage, ClassSummary } from "@/features/catalog/types";
import type {
  AdminClassSummary,
  AssignedTa,
  CreateAdminClassPayload,
  TaAssignment,
} from "@/features/classes/admin.types";
import type { ClassStudent, EnrollmentResult } from "@/features/classes/types";
import axiosInstance from "@/services";

export function getClasses(
  after?: string,
  signal?: AbortSignal,
): Promise<CatalogPage<ClassSummary>> {
  return axiosInstance.get<
    CatalogPage<ClassSummary>,
    CatalogPage<ClassSummary>
  >(API_ROUTE.CLASSES.LIST.API, {
    params: after ? { after } : undefined,
    signal,
  });
}

export function getClassDetail(
  classId: string,
  signal?: AbortSignal,
): Promise<ClassSummary> {
  return axiosInstance.get<ClassSummary, ClassSummary>(
    `${API_ROUTE.CLASSES.DETAIL.API}/${encodeURIComponent(classId)}`,
    { signal },
  );
}

export function getClassStudents(
  classId: string,
  after?: string,
  signal?: AbortSignal,
): Promise<CatalogPage<ClassStudent>> {
  return axiosInstance.get<
    CatalogPage<ClassStudent>,
    CatalogPage<ClassStudent>
  >(
    `${API_ROUTE.CLASSES.DETAIL.API}/${encodeURIComponent(classId)}${API_ROUTE.CLASSES.STUDENTS.API}`,
    {
      params: after ? { after } : undefined,
      signal,
    },
  );
}

export function addClassStudent(
  classId: string,
  email: string,
  signal?: AbortSignal,
): Promise<EnrollmentResult> {
  return axiosInstance.post<EnrollmentResult, EnrollmentResult>(
    `${API_ROUTE.CLASSES.DETAIL.API}/${encodeURIComponent(classId)}${API_ROUTE.CLASSES.STUDENTS.API}`,
    { email },
    { signal },
  );
}

export function getAdminClasses(
  after?: string,
  signal?: AbortSignal,
): Promise<CatalogPage<AdminClassSummary>> {
  return axiosInstance.get<
    CatalogPage<AdminClassSummary>,
    CatalogPage<AdminClassSummary>
  >(API_ROUTE.ADMIN.CLASSES.API, {
    params: after ? { after } : undefined,
    signal,
  });
}

export function createAdminClass(
  payload: CreateAdminClassPayload,
  signal?: AbortSignal,
): Promise<AdminClassSummary> {
  return axiosInstance.post<AdminClassSummary, AdminClassSummary>(
    API_ROUTE.ADMIN.CLASSES.API,
    payload,
    { signal },
  );
}

export function getAdminClassDetail(
  classId: string,
  signal?: AbortSignal,
): Promise<AdminClassSummary> {
  return axiosInstance.get<AdminClassSummary, AdminClassSummary>(
    `${API_ROUTE.ADMIN.CLASS_DETAIL.API}/${encodeURIComponent(classId)}`,
    { signal },
  );
}

export function getAdminClassTas(
  classId: string,
  after?: string,
  signal?: AbortSignal,
): Promise<CatalogPage<AssignedTa>> {
  return axiosInstance.get<CatalogPage<AssignedTa>, CatalogPage<AssignedTa>>(
    `${API_ROUTE.ADMIN.CLASS_DETAIL.API}/${encodeURIComponent(classId)}${API_ROUTE.ADMIN.CLASS_TAS.API}`,
    {
      params: after ? { after } : undefined,
      signal,
    },
  );
}

export function assignClassTa(
  classId: string,
  email: string,
  signal?: AbortSignal,
): Promise<TaAssignment> {
  return axiosInstance.post<TaAssignment, TaAssignment>(
    `${API_ROUTE.ADMIN.CLASS_DETAIL.API}/${encodeURIComponent(classId)}${API_ROUTE.ADMIN.CLASS_TAS.API}`,
    { email },
    { signal },
  );
}
