import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAllPages, type AllPagesQuery } from "./useAllPages";

function query(overrides: Partial<AllPagesQuery<string>> = {}): AllPagesQuery<string> {
  return {
    data: { pages: [{ items: ["a", "b"] }] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    ...overrides,
  };
}

describe("useAllPages", () => {
  it("returns the rows of every page loaded, in order, and is not loading when there is no more", () => {
    const { result } = renderHook(() =>
      useAllPages(query({ data: { pages: [{ items: ["a"] }, { items: ["b", "c"] }] } })),
    );
    expect(result.current.items).toEqual(["a", "b", "c"]);
    expect(result.current.isLoading).toBe(false);
  });

  it("asks for the next page at once, and stays loading until the last page is in", () => {
    const fetchNextPage = vi.fn();
    const { result, rerender } = renderHook(
      ({ q }) => useAllPages(q),
      { initialProps: { q: query({ hasNextPage: true, fetchNextPage }) } },
    );
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
    expect(result.current.isLoading).toBe(true);

    rerender({ q: query({ hasNextPage: false, fetchNextPage }) });
    expect(result.current.isLoading).toBe(false);
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("does not ask again while a page is on its way", () => {
    const fetchNextPage = vi.fn();
    renderHook(() => useAllPages(query({ hasNextPage: true, isFetchingNextPage: true, fetchNextPage })));
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it("stops asking and reports the error when a page fails, instead of looping", () => {
    const fetchNextPage = vi.fn();
    const failure = new Error("boom");
    const { result } = renderHook(() =>
      useAllPages(query({ hasNextPage: true, isError: true, error: failure, fetchNextPage })),
    );
    expect(fetchNextPage).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    expect(result.current.error).toBe(failure);
    expect(result.current.isLoading).toBe(false);
  });

  it("is loading before the first page and has no rows", () => {
    const { result } = renderHook(() => useAllPages(query({ data: undefined, isLoading: true })));
    expect(result.current.items).toEqual([]);
    expect(result.current.isLoading).toBe(true);
  });
});
