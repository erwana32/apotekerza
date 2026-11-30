import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import type { Me } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { isSessionExpired } from "@/shared/errorMessages";

/** Query keys for the session, kept out of components (apps/web/AGENTS.md). */
export const authKeys = {
  me: ["identity", "me"] as const,
};

type LoginInput = { username: string; password: string };

type AuthValue = {
  user: Me["user"] | null;
  permissions: string[];
  hasPermission: (permission: string) => boolean;
  isLoading: boolean;
  error: unknown;
  login: ReturnType<typeof useLogin>;
  logout: ReturnType<typeof useLogout>;
};

const AuthContext = createContext<AuthValue | null>(null);

/**
 * useMeQuery loads the signed-in user at startup (GetMe). A missing or expired
 * session is not an error the UI shows: it resolves to `null` and the route
 * guard sends the visitor to the login page. Any other failure (for example a
 * network error) is surfaced so a screen can show an error state.
 */
function useMeQuery() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: async (): Promise<Me | null> => {
      try {
        // `?? null` guards a degenerate response (for example a remount that
        // resolves with no body): no user is anonymous, never `undefined`.
        return (await unwrap(await api.GET("/api/v1/identity/me"))) ?? null;
      } catch (error) {
        if (isSessionExpired(error)) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}

function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: LoginInput) =>
      unwrap(await api.POST("/api/v1/identity/login", { body: input })),
    onSuccess: (me) => {
      queryClient.setQueryData(authKeys.me, me);
    },
  });
}

function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.POST("/api/v1/identity/logout");
    },
    onSettled: () => {
      // Clear the session and every cached resource: the next user must not read
      // the previous user's data from the cache.
      queryClient.setQueryData(authKeys.me, null);
      queryClient.clear();
    },
  });
}

/**
 * AuthProvider is the one place the app reads the session. It exposes the user,
 * the flat permission list (the union over the user's active groups, computed by
 * the server), and the login/logout actions.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const query = useMeQuery();
  const login = useLogin();
  const logout = useLogout();

  const permissions = useMemo(() => query.data?.permissions ?? [], [query.data]);
  const hasPermission = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions],
  );

  const value = useMemo<AuthValue>(
    () => ({
      user: query.data?.user ?? null,
      permissions,
      hasPermission,
      isLoading: query.isLoading,
      error: query.error,
      login,
      logout,
    }),
    [query.data, query.isLoading, query.error, permissions, hasPermission, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** useAuth reads the session; it must be used inside AuthProvider. */
export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider");
  }
  return context;
}
