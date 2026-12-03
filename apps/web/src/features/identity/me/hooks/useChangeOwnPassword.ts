import type { components } from "@apotekerza/api-client";
import { useMutation } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";

/**
 * useChangeOwnPassword changes the signed-in user's password. The server ends
 * the user's other sessions and keeps this one, so the browser stays signed in
 * and no cache needs refreshing.
 */
export function useChangeOwnPassword() {
  return useMutation({
    mutationFn: async (body: components["schemas"]["ChangeOwnPasswordRequest"]) => {
      // unwrap throws the ApiError of a failed answer (a wrong current password is INVALID_CREDENTIALS);
      // without it a failure would be taken for a success.
      await unwrap(await api.POST("/api/v1/identity/me/password", { body }));
    },
  });
}
