import { useEffect, useState } from "react";

/**
 * useDebouncedValue delays a fast-changing value (a search box) so the server is
 * asked once after the user pauses, not on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
