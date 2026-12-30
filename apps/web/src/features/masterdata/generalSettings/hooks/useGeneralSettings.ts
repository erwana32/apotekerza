import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { GeneralSettings, UpdateGeneralSettingsRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

export const generalSettingsKeys = { all: ["masterdata", "generalSettings"] as const };

/** useGeneralSettings reads the settings of the signed-in user's company. */
export function useGeneralSettings() {
  return useQuery({
    queryKey: generalSettingsKeys.all,
    queryFn: async () => unwrap(await api.GET("/api/v1/ms/general-settings")),
  });
}

/** useUpdateGeneralSettings saves them; an omitted value goes back to the default. */
export function useUpdateGeneralSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateGeneralSettingsRequest) =>
      unwrap(await api.PUT("/api/v1/ms/general-settings", { body })),
    onSuccess: (settings: GeneralSettings) => {
      queryClient.setQueryData(generalSettingsKeys.all, settings);
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
