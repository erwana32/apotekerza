import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { AuthProvider } from "@/shared/auth/AuthProvider";
import { createQueryClient } from "@/shared/queryClient";

/**
 * AppProviders wraps the app in the two providers it needs: TanStack Query for
 * server state and the auth provider for the session. The QueryClient is created
 * once per app instance, so a re-render never drops the cache.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createQueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
