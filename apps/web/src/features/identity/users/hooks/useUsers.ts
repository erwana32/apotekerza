import type { components } from "@apotekerza/api-client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** One page size for the user list; the screen appends with LoadMore. */
/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Every cache key of the user resource lives here (apps/web/AGENTS.md). */
export const userKeys = {
  all: ["identity", "users"] as const,
  list: (search: string) => [...userKeys.all, "list", search] as const,
  detail: (userId: string) => [...userKeys.all, "detail", userId] as const,
};

/** useUserList loads one cursor page at a time with server-side search. */
export function useUserList(search: string) {
  return useInfiniteQuery({
    queryKey: userKeys.list(search),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/identity/users", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: search.trim() || undefined,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useUser loads one user with its group ids. */
export function useUser(userId: string) {
  return useQuery({
    queryKey: userKeys.detail(userId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/identity/users/{userId}", {
          params: { path: { userId } },
        }),
      ),
    enabled: Boolean(userId),
  });
}

/** useCreateUser creates a user and refreshes every user list. */
export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: components["schemas"]["CreateUserRequest"]) =>
      unwrap(await api.POST("/api/v1/identity/users", { body })),
    onSuccess: (user) => {
      queryClient.setQueryData(userKeys.detail(user.id), user);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateUser replaces a user's display name, active flag, and groups. */
export function useUpdateUser(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: components["schemas"]["UpdateUserRequest"]) =>
      unwrap(
        await api.PATCH("/api/v1/identity/users/{userId}", {
          params: { path: { userId } },
          body,
        }),
      ),
    onSuccess: (user) => {
      queryClient.setQueryData(userKeys.detail(user.id), user);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useResetUserPassword sets a new password and ends every session of the user. */
export function useResetUserPassword(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (newPassword: string) => {
      await unwrap(
        await api.POST("/api/v1/identity/users/{userId}/password", {
          params: { path: { userId } },
          body: { newPassword },
        }),
      );
    },
    onSuccess: () => {
      // The reset appends an audit event; refresh the user's history if shown.
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
