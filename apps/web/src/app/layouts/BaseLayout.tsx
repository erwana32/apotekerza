import { LogOut } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";

import { baseMenuGroups } from "@/app/routes";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { AppLogo } from "@/shared/brand/AppLogo";
import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";

/**
 * BaseLayout is the signed-in shell: the company mark and name, the sidebar
 * menu filtered by the user's permissions, and a user menu with logout.
 *
 * The menu is derived from the route tree, so hiding an entry is the same
 * permission check the route guard performs. Printing hides the shell and keeps
 * only the screen content (`index.css`, `@media print`).
 */
export function BaseLayout() {
  const { user, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const groups = baseMenuGroups(hasPermission);

  const onLogout = async () => {
    try {
      await logout.mutateAsync();
    } catch {
      // Even if the server call fails, the local session is cleared; send the
      // user to the login page rather than trapping them in the shell.
    }
    navigate(PATHS.login, { replace: true });
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="flex flex-col border-b border-line bg-surface lg:border-r lg:border-b-0 print:hidden">
        <div className="flex items-center gap-2 px-4 py-4">
          <AppLogo size={36} />
          <div>
            <p className="text-sm font-semibold text-ink">Apotek Erza</p>
            <p className="text-xs text-ink-muted">Sistem ERP Apotek</p>
          </div>
        </div>

        <nav aria-label="Menu utama" className="flex-1 px-2 py-2">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="px-2 pb-1 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.path === PATHS.home}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2 rounded-md px-2 py-2 text-sm",
                          isActive
                            ? "bg-brand-blue/10 font-medium text-brand-blue-dark"
                            : "text-ink hover:bg-surface-muted",
                        )
                      }
                    >
                      <item.icon className="size-4" aria-hidden="true" />
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-4 py-3">
          <p className="text-sm font-medium text-ink">{user?.displayName}</p>
          <p className="text-xs text-ink-muted">{user?.username}</p>
          {hasPermission("identity.session.write") && (
            <NavLink
              to={PATHS.identity.me.password}
              className="mt-1 mb-2 block text-sm text-brand-blue-dark hover:underline"
            >
              Ubah kata sandi
            </NavLink>
          )}
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={onLogout}
            disabled={logout.isPending}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </aside>

      <main className="min-w-0 p-4 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
