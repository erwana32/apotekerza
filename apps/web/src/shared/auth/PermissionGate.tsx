import type { ReactNode } from "react";

import { useAuth } from "./AuthProvider";

/**
 * PermissionGate renders its children only when the signed-in user holds
 * `permission`. It is for menu entries and action buttons, never for security:
 * the backend checks the same permission on every request.
 */
export function PermissionGate({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { hasPermission } = useAuth();
  return hasPermission(permission) ? <>{children}</> : null;
}
