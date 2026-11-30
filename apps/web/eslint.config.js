import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "node_modules", "public"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // The brand copy step and the tooling configs run in Node, not in the
    // browser.
    files: ["scripts/**/*.{js,mjs}", "*.config.ts", "*.config.js", "vitest.setup.ts"],
    languageOptions: { globals: globals.node },
  },
);
