import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { PATHS } from "@/paths";
import { Spinner } from "@/shared/ui/Spinner";

import { useAuth } from "./AuthProvider";

export type RouteGuardProps = {
  /**
   * The `x-permission` the screen needs (e.g. `identity.user.write`). A route
   * without one still requires a signed-in user; the login page is rendered
   * outside the guard. The backend checks the same permission: hiding a screen
   * is not security (apps/web/AGENTS.md).
   */
  permission?: string;
  /** Rendered when a signed-in user lacks the permission. */
  fallback: ReactNode;
  children: ReactNode;
};

/**
 * RouteGuard loads the session once per navigation and either renders the
 * screen, sends the visitor to the login page (remembering where they were),
 * or shows the no-access fallback.
 */
export function RouteGuard({ permission, fallback, children }: RouteGuardProps) {
  const { user, isLoading, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="grid min-h-48 place-items-center">
        <Spinner label="Memuat sesi…" />
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to={PATHS.login}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (permission && !hasPermission(permission)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
