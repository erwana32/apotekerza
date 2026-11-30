import { describe, expect, it } from "vitest";

import { ApiError, isApiError, isApiErrorBody, toApiError } from "./apiClient";

describe("toApiError", () => {
  it("keeps the backend code, status, and details", () => {
    const error = toApiError(
      { code: "USERNAME_TAKEN", message: "username already exists", details: { field: "username" } },
      409,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("USERNAME_TAKEN");
    expect(error.status).toBe(409);
    expect(error.details).toEqual({ field: "username" });
  });

  it("defaults details to an empty object when the body has none", () => {
    const error = toApiError({ code: "PERMISSION_DENIED", message: "permission denied" }, 403);
    expect(error.details).toEqual({});
  });

  it("maps a transport failure or unknown body to NETWORK_ERROR", () => {
    expect(toApiError(undefined).code).toBe("NETWORK_ERROR");
    expect(toApiError(null).code).toBe("NETWORK_ERROR");
    expect(toApiError("plain text").code).toBe("NETWORK_ERROR");
    expect(toApiError({ message: "no code" }).code).toBe("NETWORK_ERROR");
  });

  it("never uses the English developer message as the error message", () => {
    const error = toApiError({ code: "INVALID_CREDENTIALS", message: "invalid username or password" }, 401);
    expect(error.message).toBe("INVALID_CREDENTIALS");
  });
});

describe("type guards", () => {
  it("recognises the documented error body shape", () => {
    expect(isApiErrorBody({ code: "A", message: "b" })).toBe(true);
    expect(isApiErrorBody({ code: "A" })).toBe(false);
    expect(isApiErrorBody([])).toBe(false);
  });

  it("recognises an ApiError", () => {
    expect(isApiError(new ApiError("SESSION_EXPIRED", 401))).toBe(true);
    expect(isApiError(new Error("SESSION_EXPIRED"))).toBe(false);
  });
});
