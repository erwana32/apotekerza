import { ChevronDown, ChevronsLeft, ChevronsRight, Menu, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, matchPath, NavLink, Outlet, useLocation } from "react-router-dom";

import { baseMenuGroups } from "@/app/routes";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { AppLogo } from "@/shared/brand/AppLogo";
import { PageActionsSlotContext } from "@/shared/components/pageActionsSlot";
import { PageTitleContext } from "@/shared/components/pageTitle";
import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";
import { Tooltip } from "@/shared/ui/Tooltip";
import { useMediaQuery } from "@/shared/useMediaQuery";

import { AccountMenu } from "./AccountMenu";
import { useExpandedGroups } from "./useExpandedGroups";
import { useSidebarCollapsed } from "./useSidebarCollapsed";

const CRUMB =
  "rounded-md px-1.5 py-0.5 hover:bg-brand-pink-tint hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-blue-dark";

/**
 * Classes shared by the menu items of the expanded sidebar and the icon rail.
 * The selected item is on a blue tint, with its bar, icon, and label in
 * `brand-blue-dark`, the colour of the primary buttons (the developer's choice
 * of 2026-12-02), bold, and carries a bar on its left edge, so the state is
 * never colour alone; hover is a pink tint (docs/branding.md, interface rules
 * 2 and 3).
 */
function itemClass(isActive: boolean, size: string) {
  return cn(
    "relative flex items-center rounded-lg text-sm",
    size,
    isActive
      ? "bg-brand-blue-tint font-semibold text-brand-blue-dark before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:rounded-full before:bg-brand-blue-dark"
      : "text-ink hover:bg-brand-pink-tint",
  );
}

/**
 * BaseLayout is the signed-in shell: the company mark, the sidebar menu derived
 * from the route tree and filtered by permission, and (from 768 px) a top bar
 * with the position of the current screen and the account menu.
 *
 * The sidebar follows docs/design-system.md section 2. From 768 px up it is a
 * light side panel that stays in place while the page scrolls (the selected
 * item is a blue tint with a blue bar, icon, and label; hover is the pink
 * tint), with groups that open and close independently and a 72 px icon rail
 * when collapsed. On a phone it is a bar that stays at
 * the top with a menu button; the menu opens as a panel under the bar and closes
 * when the user picks a screen. Printing hides the shell (`index.css`).
 */
export function BaseLayout() {
  const { hasPermission } = useAuth();
  const { pathname } = useLocation();
  const { collapsed, toggle } = useSidebarCollapsed();
  const wide = useMediaQuery("(min-width: 768px)", true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pageTitle, setPageTitle] = useState<string>();
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const [tabsSlot, setTabsSlot] = useState<HTMLElement | null>(null);
  const [toolbarActive, setToolbarActive] = useState(false);
  const [tabsActive, setTabsActive] = useState(false);
  const [phoneBar, setPhoneBar] = useState(false);
  const actionsSlotValue = useMemo(
    () => ({
      slot: actionsSlot,
      setSlot: setActionsSlot,
      tabsSlot,
      setTabsSlot,
      toolbarActive,
      setToolbarActive,
      tabsActive,
      setTabsActive,
      phoneBar,
      setPhoneBar,
    }),
    [actionsSlot, tabsSlot, toolbarActive, tabsActive, phoneBar],
  );
  const groups = baseMenuGroups(hasPermission);
  // The icon rail is a wide-screen layout; a phone always shows the full menu.
  const rail = wide && collapsed;

  /*
   * The group of the current route comes from the router, not a second state
   * that could disagree with it. NavLink uses the same `end` rule, so the
   * highlighted item and the opened group always point at the same screen.
   */
  const activeGroup = groups.find((group) =>
    group.items.some((item) =>
      matchPath({ path: item.path, end: item.path === PATHS.home }, pathname),
    ),
  );
  const activeItem = activeGroup?.items.find((item) =>
    matchPath({ path: item.path, end: item.path === PATHS.home }, pathname),
  );
  const activeGroupLabel = activeGroup?.label;
  // On the list screen itself the last crumb is the current page; on a new, detail, or edit screen it links back to the list.
  const onItemScreen = activeItem ? Boolean(matchPath({ path: activeItem.path, end: true }, pathname)) : false;
  // A new, detail, or edit screen adds its own title as the last crumb (never the same word twice).
  const currentTitle =
    activeItem && !onItemScreen && pageTitle && pageTitle !== activeItem.label ? pageTitle : undefined;
  const onOwnPasswordScreen = Boolean(matchPath({ path: PATHS.identity.me.password, end: true }, pathname));
  const { isOpen, toggle: toggleGroup, openGroup } = useExpandedGroups(activeGroupLabel);

  // The content area is the scroller (the shell never moves), so a new screen starts at its top.
  const contentRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // On a phone the menu closes by itself once a screen is chosen, and with Escape.
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const toggleLabel = wide
    ? collapsed
      ? "Perbesar sidebar"
      : "Perkecil sidebar"
    : menuOpen
      ? "Tutup menu"
      : "Buka menu";
  const ToggleIcon = wide ? (collapsed ? ChevronsRight : ChevronsLeft) : menuOpen ? X : Menu;
  const onToggle = wide ? toggle : () => setMenuOpen((open) => !open);
  const toggleExpanded = wide ? !collapsed : menuOpen;

  const nav = (
    <nav
      aria-label="Menu utama"
      className={cn("flex-1 overflow-y-auto py-2", rail ? "px-2" : "px-3")}
    >
      {rail
        ? (
            <ul className="space-y-1">
              {groups.map((group) => {
                const active = group.label === activeGroupLabel;
                const single = group.items.length === 1;
                const className = itemClass(active, "size-12 justify-center");
                const icon = (
                  <>
                    <group.icon
                      className={cn("size-5", active ? "text-brand-blue-dark" : "text-ink-muted")}
                      aria-hidden="true"
                    />
                    <span className="sr-only">{group.label}</span>
                  </>
                );
                return (
                  <li key={group.label}>
                    {single ? (
                      // One screen: the icon opens it.
                      <Link
                        to={group.items[0].path}
                        title={group.label}
                        aria-current={active ? "page" : undefined}
                        className={className}
                      >
                        {icon}
                      </Link>
                    ) : (
                      // Several screens: the rail has no room for them, so the icon
                      // widens the sidebar with this group open.
                      <button
                        type="button"
                        title={`${group.label} (perbesar sidebar)`}
                        aria-current={active ? "true" : undefined}
                        onClick={() => {
                          openGroup(group.label);
                          toggle();
                        }}
                        className={className}
                      >
                        {icon}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        : groups.map((group, index) => {
            const open = isOpen(group.label);
            const panelId = `sidebar-group-${index}`;
            return (
              <div key={group.label} className="mb-1">
                <Button
                  variant="ghost"
                  size="menu"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  className="text-xs font-semibold tracking-wide text-ink-muted uppercase hover:text-ink"
                >
                  <group.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 text-left">{group.label}</span>
                  <ChevronDown
                    className={cn("size-4 transition-transform", open && "rotate-180")}
                    aria-hidden="true"
                  />
                </Button>
                {open && (
                  <ul id={panelId} className="mt-1 space-y-1">
                    {group.items.map((item) => (
                      <li key={item.path}>
                        <NavLink
                          to={item.path}
                          end={item.path === PATHS.home}
                          className={({ isActive }) => itemClass(isActive, "py-1.5 pr-3 pl-10")}
                        >
                          {item.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
    </nav>
  );

  return (
    <PageTitleContext.Provider value={setPageTitle}>
      <PageActionsSlotContext.Provider value={actionsSlotValue}>
    <div
      className={cn(
        "relative flex h-dvh flex-col overflow-hidden md:grid md:grid-rows-1 print:block print:h-auto print:overflow-visible",
        collapsed ? "md:grid-cols-[4.5rem_1fr]" : "md:grid-cols-[16rem_1fr]",
      )}
    >
      <aside
        id="main-sidebar"
        aria-label="Kerangka aplikasi"
        className={cn(
          "relative z-30 flex shrink-0 flex-col border-b border-line bg-surface text-ink print:hidden md:h-full md:min-h-0 md:border-r md:border-b-0",
          rail && "md:w-18 md:items-center",
        )}
      >
        <div
          className={cn(
            "flex h-13 items-center gap-2 px-4 md:h-auto md:py-3",
            rail && "md:flex-col md:px-0",
          )}
        >
          <AppLogo size={rail ? 32 : 36} />
          {!rail && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">Apotek Erza</p>
              <p className="truncate text-xs text-ink-muted">Sistem ERP Apotek</p>
            </div>
          )}
          {!wide && <AccountMenu compact className="ml-auto" />}
          <Tooltip content={toggleLabel} className={cn(wide && (rail ? "ml-auto md:ml-0" : "ml-auto"))}>
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggle}
              aria-label={toggleLabel}
              aria-expanded={toggleExpanded}
              aria-controls={wide || menuOpen ? "main-sidebar-body" : undefined}
              className="text-ink-muted hover:text-ink"
            >
              <ToggleIcon className="size-5" aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>

        {wide ? (
          <div id="main-sidebar-body" className="flex min-h-0 flex-1 flex-col">
            {nav}
          </div>
        ) : (
          menuOpen && (
            <>
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => setMenuOpen(false)}
                className="fixed inset-x-0 top-14 bottom-0 -z-10 bg-scrim"
              />
              <div
                id="main-sidebar-body"
                className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-3.5rem)] flex-col overflow-y-auto border-b border-line bg-surface shadow-lg"
              >
                {nav}
              </div>
            </>
          )
        )}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col print:block">
        {wide && (
          <header
            aria-label="Bilah atas"
            className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-5 print:hidden lg:px-6"
          >
            {activeGroup && activeItem ? (
              <nav aria-label="Posisi layar">
                <ol className="flex min-w-0 items-center gap-1 text-sm text-ink-muted">
                  <li>
                    {/* A group is not a screen: its link opens the first screen of the group. */}
                    <Link to={activeGroup.items[0].path} className={CRUMB}>
                      {activeGroup.label}
                    </Link>
                  </li>
                  <li aria-hidden="true">/</li>
                  <li>
                    {onItemScreen ? (
                      <span aria-current="page" className="px-1.5 py-0.5 font-medium text-ink">
                        {activeItem.label}
                      </span>
                    ) : (
                      <Link to={activeItem.path} className={CRUMB}>
                        {activeItem.label}
                      </Link>
                    )}
                  </li>
                  {currentTitle && (
                    <>
                      <li aria-hidden="true">/</li>
                      <li className="min-w-0">
                        <span
                          aria-current="page"
                          className="block max-w-[28rem] truncate px-1.5 py-0.5 font-medium text-ink"
                        >
                          {currentTitle}
                        </span>
                      </li>
                    </>
                  )}
                </ol>
              </nav>
            ) : onOwnPasswordScreen ? (
              <nav aria-label="Posisi layar">
                <ol className="flex items-center gap-1 text-sm text-ink-muted">
                  <li className="px-1.5 py-0.5">Akun saya</li>
                  <li aria-hidden="true">/</li>
                  <li>
                    <span aria-current="page" className="px-1.5 py-0.5 font-medium text-ink">
                      Ubah kata sandi
                    </span>
                  </li>
                </ol>
              </nav>
            ) : (
              <span />
            )}
            <AccountMenu />
          </header>
        )}
        <main
          ref={contentRef}
          className={cn(
            "relative min-h-0 flex-1 overflow-y-auto p-4 md:p-5 lg:p-6 print:overflow-visible",
            phoneBar && "max-md:pb-24",
          )}
        >
          <Outlet />
        </main>
      </div>
    </div>
      </PageActionsSlotContext.Provider>
    </PageTitleContext.Provider>
  );
}
