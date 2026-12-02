import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";

import { onSessionExpired } from "./sessionEvents";

/**
 * SessionExpiredListener turns a `SESSION_EXPIRED` failure (published by the
 * QueryClient) into navigation to the login page, remembering the current path
 * so the login page can return the user to it afterwards and say why the user
 * is there (`reason: "expired"`).
 *
 * Rendered inside the router. It never redirects away from the login page, so a
 * session that expires while the form is open does not loop.
 */
export function SessionExpiredListener() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;

  useEffect(
    () =>
      onSessionExpired(() => {
        const current = locationRef.current;
        if (current.pathname === PATHS.login) {
          return;
        }
        navigate(PATHS.login, {
          replace: true,
          state: { from: current.pathname + current.search, reason: "expired" },
        });
      }),
    [navigate],
  );

  return null;
}
