import { useCallback, useEffect, useState } from "react";

/** The page sizes the user can pick. */
export const PAGE_SIZES = [10, 20, 50, 100, 200] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

const STORAGE_KEY = "apotekerza.list.pageSize";
const DEFAULT_PAGE_SIZE: PageSize = 20;

function readPageSize(): PageSize {
  try {
    const stored = Number(globalThis.localStorage.getItem(STORAGE_KEY));
    return (PAGE_SIZES as readonly number[]).includes(stored) ? (stored as PageSize) : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}

export type PagedRowsInput<T> = {
  /** Every row loaded so far, after the filters that run in the browser. */
  rows: T[];
  /** The API has more rows after the last one loaded. */
  hasMore: boolean;
  /** The next batch is on its way. */
  isFetchingMore: boolean;
  fetchMore: () => void;
  /** Changes whenever the search or a filter changes; the list goes back to page 1. */
  resetKey: string;
};

export type PagedRows<T> = {
  /** The rows of the current page. */
  rows: T[];
  /** How many rows come before this page: the number of the first row is `offset + 1`. */
  offset: number;
  pageSize: PageSize;
  setPageSize: (size: PageSize) => void;
  page: number;
  hasPrevious: boolean;
  hasNext: boolean;
  /** The next page is being loaded. */
  loadingNext: boolean;
  previous: () => void;
  next: () => void;
  /** The number of rows when all of them are loaded, otherwise `null`. */
  total: number | null;
  /** The pager is of no use: everything fits the smallest page. */
  hidden: boolean;
};

/**
 * usePagedRows turns the rows a keyset-paginated list has loaded into pages of
 * 10, 20, 50, 100, or 200 rows. The API has no page numbers and no total (and
 * serves at most 100 rows at a time), so the pages are cut in the browser and
 * the next batch is fetched as soon as a page, plus one row to know that a next
 * page exists, is not yet covered. A filter that runs in the browser works on all
 * the rows loaded, and the page size is remembered (browser storage is a
 * convenience, never required).
 */
export function usePagedRows<T>({ rows, hasMore, isFetchingMore, fetchMore, resetKey }: PagedRowsInput<T>): PagedRows<T> {
  const [pageSize, setPageSizeState] = useState<PageSize>(readPageSize);
  const [page, setPage] = useState(0);

  // A new search or filter starts again from the first page.
  useEffect(() => setPage(0), [resetKey]);

  // Load until the page and one row beyond it are there (or there is no more).
  const needed = (page + 1) * pageSize + 1;
  useEffect(() => {
    if (rows.length < needed && hasMore && !isFetchingMore) {
      fetchMore();
    }
  }, [rows.length, needed, hasMore, isFetchingMore, fetchMore]);

  // When a filter leaves fewer rows than the page reached, step back to the last page that has rows.
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  useEffect(() => {
    if (!hasMore && page > lastPage) {
      setPage(lastPage);
    }
  }, [hasMore, page, lastPage]);

  const setPageSize = useCallback((size: PageSize) => {
    setPageSizeState(size);
    setPage(0);
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, String(size));
    } catch {
      // Never let a storage failure break the list.
    }
  }, []);

  const offset = page * pageSize;
  const hasNext = rows.length > offset + pageSize;
  return {
    rows: rows.slice(offset, offset + pageSize),
    offset,
    pageSize,
    setPageSize,
    page,
    hasPrevious: page > 0,
    hasNext,
    loadingNext: !hasNext && hasMore,
    previous: () => setPage((current) => Math.max(0, current - 1)),
    next: () => setPage((current) => (hasNext ? current + 1 : current)),
    total: hasMore ? null : rows.length,
    hidden: rows.length <= PAGE_SIZES[0] && !hasMore,
  };
}
