import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "apotekerza.sidebar.groups";

/**
 * readGroups reads the remembered open groups. Storage is a convenience, not a
 * requirement: when it is blocked or holds junk, no group is remembered and the
 * current route's group opens by itself.
 */
function readGroups(): string[] {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * useExpandedGroups owns which sidebar groups are open. Groups open and close
 * independently, so any number of them can be open at the same time. The group
 * that holds the current screen is opened whenever the route changes, so the
 * highlighted item is never hidden, but it can still be closed by hand later.
 * The open set is remembered across reloads in browser storage, never required
 * to render.
 */
export function useExpandedGroups(activeGroup: string | undefined) {
  // The current screen's group is open from the very first paint, so the
  // highlighted item never flashes in after the menu has rendered closed.
  const [open, setOpen] = useState<string[]>(() => {
    const remembered = readGroups();
    return activeGroup && !remembered.includes(activeGroup)
      ? [...remembered, activeGroup]
      : remembered;
  });

  useEffect(() => {
    if (activeGroup) {
      setOpen((current) => (current.includes(activeGroup) ? current : [...current, activeGroup]));
    }
  }, [activeGroup]);

  useEffect(() => {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(open));
    } catch {
      // Never let a storage failure break rendering or the toggle.
    }
  }, [open]);

  const isOpen = useCallback((group: string) => open.includes(group), [open]);
  const toggle = useCallback(
    (group: string) =>
      setOpen((current) =>
        current.includes(group) ? current.filter((item) => item !== group) : [...current, group],
      ),
    [],
  );

  const openGroup = useCallback(
    (group: string) => setOpen((current) => (current.includes(group) ? current : [...current, group])),
    [],
  );

  return { isOpen, toggle, openGroup };
}
