import { useEffect } from "react";

/**
 * useUnsavedChangesWarning asks the browser to confirm before the tab is closed
 * or reloaded while a form has changes that are not saved. It does not stop
 * moving to another screen inside the app (the router in use cannot block
 * that); the toolbar's "Belum disimpan" note is the reminder there.
 */
export function useUnsavedChangesWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}
