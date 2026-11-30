import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type { CatalogPage, ClassSummary } from "@/features/catalog/types";
import type {
  AdminClassSummary,
  AssignedTa,
  CreateAdminClassPayload,
  TaAssignment,
} from "@/features/classes/admin.types";
import type { ClassStudent, EnrollmentResult } from "@/features/classes/types";
import {
  addClassStudent,
  assignClassTa,
  createAdminClass,
  getAdminClassDetail,
  getAdminClasses,
  getAdminClassTas,
  getClassDetail,
  getClasses,
  getClassStudents,
} from "@/services/apis";

export function useInfiniteClasses(token: string, enabled = true) {
  return useInfiniteQuery<CatalogPage<ClassSummary>, Error>({
    queryKey: [API_ROUTE.CLASSES.LIST.API_KEY, token],
    queryFn: ({ pageParam, signal }) =>
      getClasses(pageParam as string | undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: enabled && Boolean(token),
  });
}

export function useQueryClassDetail(
  classId: string,
  token: string,
  enabled = true,
) {
  return useQuery<ClassSummary, Error>({
    queryKey: [API_ROUTE.CLASSES.DETAIL.API_KEY, classId, token],
    queryFn: ({ signal }) => getClassDetail(classId, signal),
    enabled: enabled && Boolean(classId) && Boolean(token),
  });
}

export function useInfiniteClassStudents(
  classId: string,
  token: string,
  enabled = true,
) {
  return useInfiniteQuery<CatalogPage<ClassStudent>, Error>({
    queryKey: [API_ROUTE.CLASSES.STUDENTS.API_KEY, classId, token],
    queryFn: ({ pageParam, signal }) =>
      getClassStudents(classId, pageParam as string | undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: enabled && Boolean(classId) && Boolean(token),
  });
}

export function useMutationAddClassStudent(
  classId: string,
  options?: Omit<
    UseMutationOptions<EnrollmentResult, Error, string>,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<EnrollmentResult, Error, string>({
    mutationKey: [API_ROUTE.CLASSES.STUDENTS.API_KEY, "add", classId],
    mutationFn: (email: string) => addClassStudent(classId, email),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.CLASSES.STUDENTS.API_KEY, classId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.CLASSES.DETAIL.API_KEY, classId],
      });
      await options?.onSuccess?.(...args);
    },
  });
}

export function useInfiniteAdminClasses(token: string, enabled = true) {
  return useInfiniteQuery<CatalogPage<AdminClassSummary>, Error>({
    queryKey: [API_ROUTE.ADMIN.CLASSES.API_KEY, token],
    queryFn: ({ pageParam, signal }) =>
      getAdminClasses(pageParam as string | undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: enabled && Boolean(token),
  });
}

export function useMutationCreateAdminClass(
  options?: Omit<
    UseMutationOptions<AdminClassSummary, Error, CreateAdminClassPayload>,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<AdminClassSummary, Error, CreateAdminClassPayload>({
    mutationKey: [API_ROUTE.ADMIN.CLASSES.API_KEY, "create"],
    mutationFn: (payload) => createAdminClass(payload),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.ADMIN.CLASSES.API_KEY],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.CLASSES.LIST.API_KEY],
      });
      await options?.onSuccess?.(...args);
    },
  });
}

export function useQueryAdminClassDetail(
  classId: string,
  token: string,
  enabled = true,
) {
  return useQuery<AdminClassSummary, Error>({
    queryKey: [API_ROUTE.ADMIN.CLASS_DETAIL.API_KEY, classId, token],
    queryFn: ({ signal }) => getAdminClassDetail(classId, signal),
    enabled: enabled && Boolean(classId) && Boolean(token),
  });
}

export function useInfiniteAdminClassTas(
  classId: string,
  token: string,
  enabled = true,
) {
  return useInfiniteQuery<CatalogPage<AssignedTa>, Error>({
    queryKey: [API_ROUTE.ADMIN.CLASS_TAS.API_KEY, classId, token],
    queryFn: ({ pageParam, signal }) =>
      getAdminClassTas(classId, pageParam as string | undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: enabled && Boolean(classId) && Boolean(token),
  });
}

export function useMutationAssignClassTa(
  classId: string,
  options?: Omit<UseMutationOptions<TaAssignment, Error, string>, "mutationFn">,
) {
  const qc = useQueryClient();
  return useMutation<TaAssignment, Error, string>({
    mutationKey: [API_ROUTE.ADMIN.CLASS_TAS.API_KEY, "assign", classId],
    mutationFn: (email: string) => assignClassTa(classId, email),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.ADMIN.CLASS_TAS.API_KEY, classId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.ADMIN.CLASS_DETAIL.API_KEY, classId],
      });
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.ADMIN.CLASSES.API_KEY],
      });
      await options?.onSuccess?.(...args);
    },
  });
}
