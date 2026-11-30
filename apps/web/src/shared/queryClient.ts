import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { isSessionExpired } from "./errorMessages";
import { emitSessionExpired } from "./auth/sessionEvents";

/**
 * createQueryClient builds the app's QueryClient.
 *
 * Every failed query or mutation passes through the caches. A
 * `SESSION_EXPIRED` failure anywhere publishes a session-expired event, which
 * the router listener turns into a redirect to `/login`; the rest of the app
 * does not have to handle it. `GetMe` catches its own `SESSION_EXPIRED` and
 * resolves to `null`, so a first visit is not treated as an expiry.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (isSessionExpired(error)) {
          emitSessionExpired();
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isSessionExpired(error)) {
          emitSessionExpired();
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });
}
