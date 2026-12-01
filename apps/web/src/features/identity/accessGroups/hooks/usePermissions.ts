import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";

/** The permission registry is stable for the lifetime of the tab. */
export const permissionKeys = {
  all: ["identity", "permissions"] as const,
};

/** usePermissions loads every permission from ListPermissions (the registry). */
export function usePermissions() {
  return useQuery({
    queryKey: permissionKeys.all,
    queryFn: async () =>
      (await unwrap(await api.GET("/api/v1/identity/permissions"))).items,
    staleTime: Infinity,
  });
}
