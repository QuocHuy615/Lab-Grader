import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { API_ROUTE } from "@/constants";
import type {
  CatalogPage,
  LabDetail,
  LabSummary,
} from "@/features/catalog/types";
import type { CreateLabBody, CreatedLab } from "@/features/labs/types";
import { createLab, getLabDetail, getLabs } from "@/services/apis";

export function useInfiniteLabs(
  token: string,
  options?: { classId?: string; mine?: boolean },
  enabled = true,
) {
  const classId = options?.classId;
  const mine = options?.mine;
  return useInfiniteQuery<CatalogPage<LabSummary>, Error>({
    queryKey: [
      API_ROUTE.LABS.LIST.API_KEY,
      classId ?? "all",
      mine ? "mine" : "all",
      token,
    ],
    queryFn: ({ pageParam, signal }) =>
      getLabs(
        { classId, mine, after: pageParam as string | undefined },
        signal,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: enabled && Boolean(token),
  });
}

export function useQueryLabs(
  token: string,
  options?: { classId?: string },
  enabled = true,
) {
  const classId = options?.classId;
  return useQuery<CatalogPage<LabSummary>, Error>({
    queryKey: [API_ROUTE.LABS.LIST.API_KEY, "single", classId ?? "all", token],
    queryFn: ({ signal }) => getLabs({ classId }, signal),
    enabled: enabled && Boolean(token),
  });
}

export function useQueryLabDetail(
  labId: string,
  token: string,
  enabled = true,
) {
  return useQuery<LabDetail, Error>({
    queryKey: [API_ROUTE.LABS.DETAIL.API_KEY, labId, token],
    queryFn: ({ signal }) => getLabDetail(labId, signal),
    enabled: enabled && Boolean(labId) && Boolean(token),
  });
}

export function useMutationCreateLab(
  options?: Omit<
    UseMutationOptions<
      CreatedLab,
      Error,
      { classId: string; body: CreateLabBody }
    >,
    "mutationFn"
  >,
) {
  const qc = useQueryClient();
  return useMutation<
    CreatedLab,
    Error,
    { classId: string; body: CreateLabBody }
  >({
    mutationKey: [API_ROUTE.LABS.CREATE.API_KEY],
    mutationFn: ({ classId, body }) => createLab(classId, body),
    ...options,
    onSuccess: async (...args) => {
      await qc.invalidateQueries({
        queryKey: [API_ROUTE.LABS.LIST.API_KEY],
      });
      await options?.onSuccess?.(...args);
    },
  });
}
