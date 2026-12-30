/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Base URL of the API. Empty by default so requests are same-origin and the
   * Vite proxy (dev) or Caddy (deploy) forwards /api/v1 to the backend.
   */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Replaced by Vite (vite.config.ts). */
declare const __APP_VERSION__: string;
