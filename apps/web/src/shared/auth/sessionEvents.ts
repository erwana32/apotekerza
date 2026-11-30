/**
 * Session-expiry notifications.
 *
 * The QueryClient sees a `SESSION_EXPIRED` failure before any component does,
 * but it cannot navigate (it is outside React Router). It publishes here; a
 * listener rendered inside the router reacts by sending the visitor to the
 * login page and remembering where they were.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

/** onSessionExpired subscribes and returns an unsubscribe function. */
export function onSessionExpired(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** emitSessionExpired notifies every subscriber. */
export function emitSessionExpired(): void {
  for (const listener of listeners) {
    listener();
  }
}
