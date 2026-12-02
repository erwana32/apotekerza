import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CreateTaxRuleRequest, TaxRule, UpdateTaxRuleRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** Every cache key of the tax rule resource lives here. ListTaxRules is unpaged. */
export const taxRuleKeys = {
  all: ["masterdata", "taxRules"] as const,
  list: () => [...taxRuleKeys.all, "list"] as const,
  detail: (taxRuleId: string) => [...taxRuleKeys.all, "detail", taxRuleId] as const,
};

/** useTaxRuleList loads every tax rule; the set is small configuration data. */
export function useTaxRuleList() {
  return useQuery({
    queryKey: taxRuleKeys.list(),
    queryFn: async () => unwrap(await api.GET("/api/v1/masterdata/tax-rules")),
  });
}

/** useTaxRule loads one tax rule. */
export function useTaxRule(taxRuleId: string) {
  return useQuery({
    queryKey: taxRuleKeys.detail(taxRuleId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/masterdata/tax-rules/{taxRuleId}", {
          params: { path: { taxRuleId } },
        }),
      ),
    enabled: Boolean(taxRuleId),
  });
}

/** useCreateTaxRule creates a rule; no rule is seeded by the backend. */
export function useCreateTaxRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateTaxRuleRequest) =>
      unwrap(await api.POST("/api/v1/masterdata/tax-rules", { body })),
    onSuccess: (taxRule: TaxRule) => {
      queryClient.setQueryData(taxRuleKeys.detail(taxRule.id), taxRule);
      void queryClient.invalidateQueries({ queryKey: taxRuleKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateTaxRule replaces a rule; it is deactivated, never deleted. */
export function useUpdateTaxRule(taxRuleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateTaxRuleRequest) =>
      unwrap(
        await api.PUT("/api/v1/masterdata/tax-rules/{taxRuleId}", {
          params: { path: { taxRuleId } },
          body,
        }),
      ),
    onSuccess: (taxRule: TaxRule) => {
      queryClient.setQueryData(taxRuleKeys.detail(taxRule.id), taxRule);
      void queryClient.invalidateQueries({ queryKey: taxRuleKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
