import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { useCancelGoodsReceipt } from "./useGoodsReceipts";

vi.mock("@/shared/apiClient", () => ({
  api: { POST: vi.fn().mockResolvedValue({}) },
  unwrap: vi.fn().mockResolvedValue({}),
}));

describe("useCancelGoodsReceipt", () => {
  it("is not done until the screen has the reloaded receipt", async () => {
    const client = new QueryClient();
    let reload = () => {};
    const reloading = new Promise<void>((resolve) => {
      reload = resolve;
    });
    vi.spyOn(client, "invalidateQueries").mockReturnValue(reloading);
    const { result } = renderHook(() => useCancelGoodsReceipt("r1"), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    let done = false;
    await act(async () => {
      void result.current.mutateAsync("Salah").then(() => {
        done = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(done).toBe(false);

    await act(async () => {
      reload();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(done).toBe(true);
  });
});
