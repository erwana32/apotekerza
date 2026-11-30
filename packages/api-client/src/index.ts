import createClient from "openapi-fetch";
import type { paths } from "./generated/api";

export type { components, paths } from "./generated/api";

/**
 * createApiClient builds the typed client for the generated contract.
 *
 * `credentials: "include"` sends the HttpOnly session cookie the login endpoint
 * sets. It is redundant for a same-origin base URL, but stays correct if the
 * API is served from another origin during development.
 */
export function createApiClient(baseUrl: string) {
  return createClient<paths>({ baseUrl, credentials: "include" });
}
