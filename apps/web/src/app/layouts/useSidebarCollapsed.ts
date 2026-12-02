import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "apotekerza.sidebar.collapsed";

/**
 * readCollapsed reads the remembered shell state. Storage is a convenience, not
 * a requirement: when it is blocked (private mode, disabled storage) or holds
 * junk, the sidebar simply starts expanded.
 */
function readCollapsed(): boolean {
  try {
    return globalThis.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

/**
 * useSidebarCollapsed owns the collapsed rail state for BaseLayout. The state
 * already survives in-app navigation (the layout stays mounted); this hook only
 * carries it across a full page reload.
 */
export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(readCollapsed);

  useEffect(() => {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, String(collapsed));
    } catch {
      // Never let a storage failure break rendering or the toggle.
    }
  }, [collapsed]);

  const toggle = useCallback(() => setCollapsed((value) => !value), []);

  return { collapsed, toggle };
}
