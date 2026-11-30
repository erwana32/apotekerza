import { BrowserRouter, Route, Routes } from "react-router-dom";

import { LoginPage } from "@/features/identity/pages/LoginPage";
import { PATHS } from "@/paths";
import { RouteGuard } from "@/shared/auth/RouteGuard";
import { SessionExpiredListener } from "@/shared/auth/SessionExpiredListener";

import { BaseLayout } from "./layouts/BaseLayout";
import { NoAccessPage } from "./pages/NoAccessPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { appRoutes } from "./routes";

/**
 * AppRouter wires the route tree. The login page is the only screen outside the
 * layout and the guard; every other route is wrapped in `RouteGuard`, which
 * enforces authentication and the route's `permission`.
 *
 * `SessionExpiredListener` sits inside the router so a `SESSION_EXPIRED` from
 * any query can redirect to the login page.
 */
export function AppRouter() {
  return (
    <BrowserRouter>
      <SessionExpiredListener />
      <Routes>
        <Route path={PATHS.login} element={<LoginPage />} />

        <Route element={<BaseLayout />}>
          {appRoutes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={
                <RouteGuard permission={route.permission} fallback={<NoAccessPage />}>
                  {route.element}
                </RouteGuard>
              }
            />
          ))}
          <Route
            path="*"
            element={
              <RouteGuard fallback={<NoAccessPage />}>
                <NotFoundPage />
              </RouteGuard>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
