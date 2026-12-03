import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PAGE_SIZES, usePagedRows } from "./usePagedRows";

const rowsOf = (count: number) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));

function setup(rows: { id: number }[], extra: { hasMore?: boolean } = {}) {
  const fetchMore = vi.fn();
  const hook = renderHook(
    (props: { rows: { id: number }[]; resetKey: string; hasMore?: boolean }) =>
      usePagedRows({
        rows: props.rows,
        hasMore: props.hasMore ?? extra.hasMore ?? false,
        isFetchingMore: false,
        fetchMore,
        resetKey: props.resetKey,
      }),
    { initialProps: { rows, resetKey: "a" } },
  );
  return { ...hook, fetchMore };
}

describe("usePagedRows", () => {
  beforeEach(() => window.localStorage.clear());

  it("offers 10, 20, 50, 100, and 200 rows per page, 20 at first", () => {
    expect(PAGE_SIZES).toEqual([10, 20, 50, 100, 200]);
    const { result } = setup(rowsOf(45));
    expect(result.current.pageSize).toBe(20);
    expect(result.current.rows).toHaveLength(20);
    expect(result.current.offset).toBe(0);
    expect(result.current.total).toBe(45);
  });

  it("moves between pages and numbers the rows from where the page starts", () => {
    const { result } = setup(rowsOf(45));
    expect(result.current.hasPrevious).toBe(false);
    act(() => result.current.next());
    expect(result.current.offset).toBe(20);
    expect(result.current.rows[0].id).toBe(21);
    act(() => result.current.next());
    expect(result.current.rows).toHaveLength(5);
    expect(result.current.hasNext).toBe(false);
    act(() => result.current.next());
    expect(result.current.offset).toBe(40);
    act(() => result.current.previous());
    expect(result.current.offset).toBe(20);
  });

  it("changes the page size, goes back to the first page, and remembers the choice", () => {
    const { result } = setup(rowsOf(45));
    act(() => result.current.next());
    act(() => result.current.setPageSize(10));
    expect(result.current.page).toBe(0);
    expect(result.current.rows).toHaveLength(10);
    expect(window.localStorage.getItem("apotekerza.list.pageSize")).toBe("10");

    const again = setup(rowsOf(45));
    expect(again.result.current.pageSize).toBe(10);
  });

  it("ignores a remembered size that is not one of the options", () => {
    window.localStorage.setItem("apotekerza.list.pageSize", "37");
    expect(setup(rowsOf(45)).result.current.pageSize).toBe(20);
  });

  it("goes back to the first page when the search or a filter changes", () => {
    const { result, rerender } = setup(rowsOf(45));
    act(() => result.current.next());
    expect(result.current.page).toBe(1);
    rerender({ rows: rowsOf(45), resetKey: "b" });
    expect(result.current.page).toBe(0);
  });

  it("steps back when a filter leaves fewer rows than the page reached", () => {
    const { result, rerender } = setup(rowsOf(45));
    act(() => result.current.next());
    act(() => result.current.next());
    rerender({ rows: rowsOf(12), resetKey: "a" });
    expect(result.current.page).toBe(0);
    expect(result.current.rows).toHaveLength(12);
  });

  it("fetches the next batch while the page and one row beyond it are not covered", () => {
    const { result, fetchMore } = setup(rowsOf(20), { hasMore: true });
    // 20 rows loaded, the server has more: one more row is needed to know that a next page exists.
    expect(fetchMore).toHaveBeenCalled();
    expect(result.current.total).toBeNull();
    expect(result.current.loadingNext).toBe(true);
  });

  it("does not fetch while it already holds the page and a row beyond it", () => {
    const { fetchMore, result } = setup(rowsOf(30), { hasMore: true });
    expect(fetchMore).not.toHaveBeenCalled();
    expect(result.current.hasNext).toBe(true);
  });

  it("is hidden when everything fits the smallest page", () => {
    expect(setup(rowsOf(10)).result.current.hidden).toBe(true);
    expect(setup(rowsOf(11)).result.current.hidden).toBe(false);
    expect(setup(rowsOf(5), { hasMore: true }).result.current.hidden).toBe(false);
  });
});
