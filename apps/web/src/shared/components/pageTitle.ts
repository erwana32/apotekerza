import { createContext, useContext, useEffect } from "react";

/**
 * The shell shows the title of the open screen as the last crumb of the top bar
 * (docs/design-system.md, "Page header"). The screen already names itself in its
 * `PageHeader`, so the header reports its title to the shell instead of the shell
 * keeping a second list of titles. Outside the shell (a test, a bare render) the
 * setter does nothing.
 */
export const PageTitleContext = createContext<(title: string | undefined) => void>(() => undefined);

/** usePageTitle reports the title of the open screen to the shell, and clears it when the screen leaves. */
export function usePageTitle(title: string) {
  const setPageTitle = useContext(PageTitleContext);
  useEffect(() => {
    setPageTitle(title);
    return () => setPageTitle(undefined);
  }, [title, setPageTitle]);
}
