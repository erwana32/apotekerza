import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * The dev server proxies /api to Caddy from the dev stack (`make dev-up`, port
 * 80), which forwards /api/* to the backend, so the SPA and the API share one
 * origin in development exactly as in a deployment (deploy/Caddyfile). The
 * session cookie is therefore same-origin in both, and no CORS or cross-site
 * cookie setting is needed.
 *
 * The backend port is not published to the host, so `http://127.0.0.1:8080` is
 * not reachable in the dev stack. Set VITE_API_PROXY_TARGET (for example
 * `http://127.0.0.1:8080`) only when the backend runs directly on the host.
 */
const API_TARGET = process.env.VITE_API_PROXY_TARGET ?? "http://localhost";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    proxy: {
      "/api": { target: API_TARGET, changeOrigin: false },
    },
  },
  test: {
    // Component tests need a DOM; pure logic runs faster in node. Two projects
    // keep *.test.tsx in jsdom and every other test in node, without a
    // per-file docblock.
    projects: [
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "e2e/**"],
        },
      },
    ],
  },
});
