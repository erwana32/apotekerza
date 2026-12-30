/**
 * The version of this web build (docs/conventions/versioning.md). Vite replaces
 * `__APP_VERSION__` with the APP_VERSION build argument, or "dev".
 */
export const appVersion: string = publicVersion(__APP_VERSION__);

/** publicVersion drops the commit hash, exactly as the health probe does. */
export function publicVersion(version: string): string {
  return version.replace(/-g[0-9a-f]+/, "");
}
