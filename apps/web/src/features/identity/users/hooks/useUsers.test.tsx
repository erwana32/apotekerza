import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useResetUserPassword } from "./useUsers";

const post = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: { POST: (...args: unknown[]) => post.fn(...args) },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useResetUserPassword", () => {
  beforeEach(() => {
    post.fn = vi.fn();
  });

  it("succeeds when the server answers with no content", async () => {
    post.fn = vi.fn().mockResolvedValue({ response: { ok: true, status: 204 } });
    const { result } = renderHook(() => useResetUserPassword("u1"), { wrapper });

    await result.current.mutateAsync("baru-12345");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("fails with the ApiError of the server instead of reporting a reset that did not happen", async () => {
    post.fn = vi.fn().mockResolvedValue({
      error: { code: "USER_NOT_FOUND", message: "missing" },
      response: { ok: false, status: 404 },
    });
    const { result } = renderHook(() => useResetUserPassword("u1"), { wrapper });

    await expect(result.current.mutateAsync("baru-12345")).rejects.toMatchObject({
      code: "USER_NOT_FOUND",
      status: 404,
    });
  });
});
