import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Company, UpdateCompanyRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** Every cache key of the company resource lives here. There is no list endpoint. */
export const companyKeys = {
  all: ["masterdata", "companies"] as const,
  detail: (companyId: string) => [...companyKeys.all, "detail", companyId] as const,
};

/** useCompany loads the one pharmacy (version 1) by the id from the session. */
export function useCompany(companyId: string) {
  return useQuery({
    queryKey: companyKeys.detail(companyId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/masterdata/companies/{companyId}", {
          params: { path: { companyId } },
        }),
      ),
    enabled: Boolean(companyId),
  });
}

/** useUpdateCompany replaces the editable fields of the company. */
export function useUpdateCompany(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateCompanyRequest) =>
      unwrap(
        await api.PUT("/api/v1/masterdata/companies/{companyId}", {
          params: { path: { companyId } },
          body,
        }),
      ),
    onSuccess: (company: Company) => {
      queryClient.setQueryData(companyKeys.detail(company.id), company);
      void queryClient.invalidateQueries({ queryKey: companyKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
