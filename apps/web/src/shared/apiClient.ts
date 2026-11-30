import { createApiClient, type components } from "@apotekerza/api-client";

/**
 * The API error body (api/openapi.yaml, `Error`). `code` is the stable
 * UPPER_SNAKE value the backend documents; `message` is English for developers
 * and is never shown to the user.
 */
export type ApiErrorBody = components["schemas"]["Error"];

/**
 * ApiError is the one failure type the UI handles. It carries the backend
 * `code` so a screen maps it to Indonesian in a single place, plus the HTTP
 * status and the optional machine-readable `details`.
 */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(code: string, status: number, details: Record<string, unknown> = {}) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * toApiError converts the `error` of an openapi-fetch result into an ApiError.
 * A transport failure or a body that is not the documented shape becomes
 * NETWORK_ERROR, so a screen always has a code to translate.
 */
export function toApiError(error: unknown, status = 0): ApiError {
  if (isApiErrorBody(error)) {
    return new ApiError(error.code, status, error.details ?? {});
  }
  return new ApiError("NETWORK_ERROR", status);
}

/** isApiErrorBody narrows an unknown value to the documented error shape. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return typeof candidate.code === "string" && typeof candidate.message === "string";
}

/** isApiError narrows an unknown failure to ApiError. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * Base URL of the API. Empty by default, so requests are same-origin: the Vite
 * proxy forwards /api in development and Caddy in a deployment, and the session
 * cookie stays same-origin in both.
 */
export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "";

/**
 * The app's one API client, built from packages/api-client (generated from
 * api/openapi.yaml). The frontend never hand-writes fetch calls.
 *
 * `credentials: "include"` sends the HttpOnly session cookie. It is redundant
 * for a same-origin base URL, but keeps the behaviour correct if
 * VITE_API_BASE_URL ever points at another origin during development.
 */
export const api = createApiClient(apiBaseUrl);

/**
 * unwrap returns the success body of an openapi-fetch result, or throws the
 * typed ApiError. Call sites never inspect `response.ok` or parse the error
 * body themselves.
 */
export async function unwrap<T>(result: {
  data?: T;
  error?: unknown;
  response: Response;
}): Promise<T> {
  if (!result.response.ok || result.error !== undefined) {
    throw toApiError(result.error, result.response.status);
  }
  return result.data as T;
}
