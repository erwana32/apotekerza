import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * A flash notice is a one-time message that a screen hands to the next one
 * through the router state, for example "Produk ... disimpan." after a form
 * returns to its list. The list reads it once, shows it, and clears it from the
 * history entry, so a reload or the back button does not show it again.
 */
type FlashState = { notice: string };

/** Navigation options that carry the message: `navigate(path, flash("..."))`. */
export function flash(notice: string): { state: FlashState } {
  return { state: { notice } };
}

function noticeOf(state: unknown): string | undefined {
  const notice = (state as Partial<FlashState> | null)?.notice;
  return typeof notice === "string" ? notice : undefined;
}

export function useFlashNotice(): { notice: string | undefined; dismiss: () => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(() => noticeOf(location.state));

  useEffect(() => {
    if (noticeOf(location.state)) {
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
    // Runs once, for the entry that carried the message.
  }, []);

  return { notice, dismiss: () => setNotice(undefined) };
}
