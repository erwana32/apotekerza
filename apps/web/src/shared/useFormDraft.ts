import { useCallback, useEffect, useRef, useState } from "react";

export type FormDraft<T> = { savedAt: string; values: T; requestId?: string };

function read<T>(key: string): FormDraft<T> | null {
  try {
    const draft = JSON.parse(window.localStorage.getItem(key) ?? "null") as FormDraft<T> | null;
    return draft && typeof draft.values === "object" && draft.values !== null ? draft : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // A full or blocked storage only loses the draft, never the form.
  }
}

/**
 * useFormDraft keeps what is typed in a new form in this browser, so leaving the
 * screen does not lose it. A draft found on opening waits for `resume` or
 * `discard` and is not overwritten before that. Never use it for patient data
 * (AGENTS.md, rule 10). Without a key it does nothing.
 */
export function useFormDraft<T>({
  storageKey,
  values,
  dirty,
  requestId,
}: {
  storageKey: string | undefined;
  values: T;
  dirty: boolean;
  requestId?: string;
}) {
  const [found, setFound] = useState(() => (storageKey ? read<T>(storageKey) : null));
  const finished = useRef(false);
  const serialized = JSON.stringify(values);

  useEffect(() => {
    if (storageKey && dirty && !found && !finished.current) {
      write(
        storageKey,
        `{"savedAt":"${new Date().toISOString()}","requestId":${JSON.stringify(requestId ?? null)},"values":${serialized}}`,
      );
    }
  }, [storageKey, serialized, dirty, found, requestId]);

  /** Forgets the draft for good: the form was saved or cancelled. */
  const finish = useCallback(() => {
    finished.current = true;
    if (storageKey) {
      write(storageKey, null);
    }
  }, [storageKey]);

  const discard = useCallback(() => {
    if (storageKey) {
      write(storageKey, null);
    }
    setFound(null);
  }, [storageKey]);

  const resume = useCallback(() => {
    setFound(null);
    return found;
  }, [found]);

  return { found, resume, discard, finish };
}
