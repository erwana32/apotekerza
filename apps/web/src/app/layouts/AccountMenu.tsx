import { ChevronDown, Info, KeyRound, LogOut } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ChangeOwnPasswordDialog } from "@/features/identity/me/components/ChangeOwnPasswordDialog";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { cn } from "@/shared/cn";
import { Button } from "@/shared/ui/Button";

import { AboutDialog } from "./AboutDialog";

const ITEM =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-0";

export type AccountMenuProps = {
  /** The phone version: the initial only, without the name and the chevron. */
  compact?: boolean;
  className?: string;
};

/**
 * AccountMenu is the signed-in user's menu in the top bar: the initial and name
 * open a small panel with who is signed in, "Ubah kata sandi" (only with
 * `id.session.write`; it opens a dialog, not a page), "Tentang" (the versions), and "Keluar". It is a disclosure button, not an
 * ARIA menu: every entry is an ordinary link or button in the tab order. It
 * closes with Escape (focus returns to the button), a click outside, or a move
 * to another screen. Logging out clears the local session even if the server
 * call fails, so the user is never trapped in the shell.
 */
export function AccountMenu({ compact = false, className }: AccountMenuProps) {
  const { user, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const initial = (user?.displayName ?? "?").trim().charAt(0).toUpperCase();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const onLogout = async () => {
    try {
      await logout.mutateAsync();
    } catch {
      // Even if the server call fails, the local session is cleared; send the
      // user to the login page rather than trapping them in the shell.
    }
    navigate(PATHS.login, { replace: true });
  };

  const avatar = (size: string) => (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-brand-blue-tint font-bold text-brand-blue-dark",
        size,
      )}
    >
      {initial}
    </span>
  );

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-brand-pink-tint"
      >
        {avatar("size-8 text-sm")}
        <span className={cn("text-sm font-medium text-ink", compact && "sr-only")}>
          <span className="sr-only">Akun </span>
          {user?.displayName}
        </span>
        {!compact && <ChevronDown className="size-4 text-ink-muted" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Akun"
          className="absolute top-full right-0 z-40 mt-2 w-64 rounded-xl border border-line bg-surface p-1 shadow-md"
        >
          <div className="flex items-center gap-3 px-3 py-3">
            {avatar("size-10 text-base")}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{user?.displayName}</p>
              <p className="truncate text-xs text-ink-muted">{user?.username}</p>
            </div>
          </div>
          <div className="my-1 border-t border-line" />
          {hasPermission("id.session.write") && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setPasswordOpen(true);
              }}
              className={cn(ITEM, "text-ink hover:bg-brand-pink-tint focus-visible:outline-brand-blue-dark")}
            >
              <KeyRound className="size-4 text-ink-muted" aria-hidden="true" />
              Ubah kata sandi
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setAboutOpen(true);
            }}
            className={cn(ITEM, "text-ink hover:bg-brand-pink-tint focus-visible:outline-brand-blue-dark")}
          >
            <Info className="size-4 text-ink-muted" aria-hidden="true" />
            Tentang
          </button>
          <Button
            variant="danger-ghost"
            size="menu"
            onClick={onLogout}
            loading={logout.isPending}
            className="font-normal"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      )}
      {/* Mounted only while it is open: it needs the data layer, which the menu itself does not. */}
      {passwordOpen && (
        <ChangeOwnPasswordDialog
          open
          onClose={() => {
            setPasswordOpen(false);
            // The menu item that opened the dialog is gone; the focus goes back to the account button.
            buttonRef.current?.focus();
          }}
        />
      )}
      {aboutOpen && (
        <AboutDialog
          onClose={() => {
            setAboutOpen(false);
            buttonRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
