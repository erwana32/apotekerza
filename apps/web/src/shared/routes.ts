import type { ComponentType, ReactNode } from "react";

/**
 * AppRoute is one screen of a module.
 *
 * `permission` is the `x-permission` the screen needs. The router wraps each
 * element in `RouteGuard`, so the check is declared next to the route and cannot
 * be forgotten. A route without `permission` still requires a signed-in user
 * (the login page is rendered outside the guard).
 *
 * `menu` turns the route into a sidebar entry. Routes that are not reachable
 * from the menu (`new`, detail, edit) simply omit it.
 */
export type AppRoute = {
  /** Absolute path from `PATHS`. */
  path: string;
  element: ReactNode;
  /** Short Indonesian title shown as the document title and page heading. */
  title: string;
  /** `x-permission` from api/openapi.yaml. Omit for an authenticated-only screen. */
  permission?: string;
  menu?: {
    /** Sidebar group label, e.g. "Identitas". */
    group: string;
    /** Short Indonesian label shown in the sidebar. */
    label: string;
    /**
     * The icon of the group, shown on the main menu (the group heading and the
     * collapsed rail); the screens inside a group have no icon. Every route of
     * a group passes the same icon, so one constant per module is enough.
     */
    groupIcon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  };
};
