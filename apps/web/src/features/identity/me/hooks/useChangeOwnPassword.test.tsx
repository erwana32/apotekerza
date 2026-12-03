import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { useChangeOwnPassword } from "./useChangeOwnPassword";

const post = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: { POST: (...args: unknown[]) => post.fn(...args) },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useChangeOwnPassword", () => {
  beforeEach(() => {
    post.fn = vi.fn();
  });

  it("succeeds when the server answers with no content", async () => {
    post.fn = vi.fn().mockResolvedValue({ response: { ok: true, status: 204 } });
    const { result } = renderHook(() => useChangeOwnPassword(), { wrapper });

    await result.current.mutateAsync({ currentPassword: "lama-123", newPassword: "baru-12345" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("fails with the ApiError of the server, so a wrong current password is not reported as a success", async () => {
    post.fn = vi.fn().mockResolvedValue({
      error: { code: "INVALID_CREDENTIALS", message: "wrong" },
      response: { ok: false, status: 401 },
    });
    const { result } = renderHook(() => useChangeOwnPassword(), { wrapper });

    await expect(
      result.current.mutateAsync({ currentPassword: "salah", newPassword: "baru-12345" }),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS", status: 401 });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
  });
});
