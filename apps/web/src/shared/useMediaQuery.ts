import { useSyncExternalStore } from "react";

/**
 * useMediaQuery tells whether a CSS media query matches now and follows it when
 * the window changes. Where `matchMedia` does not exist (a test DOM, an old
 * browser) it answers `fallback`, so a screen never crashes on it.
 */
export function useMediaQuery(query: string, fallback: boolean): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof window.matchMedia !== "function") {
        return () => {};
      }
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => (typeof window.matchMedia === "function" ? window.matchMedia(query).matches : fallback),
    () => fallback,
  );
}
