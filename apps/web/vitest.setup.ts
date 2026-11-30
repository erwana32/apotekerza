// Adds the jest-dom matchers (toBeInTheDocument, toHaveAccessibleName, ...) to
// Vitest's expect and unmounts a rendered tree after every test. Loaded only by
// the jsdom project (vite.config.ts).
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);
