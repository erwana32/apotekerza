import { useEffect } from "react";

/** The part of an infinite query `useAllPages` reads; `useInfiniteQuery` satisfies it. */
export type AllPagesQuery<T> = {
  data?: { pages: { items: T[] }[] };
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
};

export type AllPages<T> = {
  /** Every row of every page loaded so far. */
  items: T[];
  /** The first page, or one of the later pages, is still on its way. */
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
};

/**
 * useAllPages turns a keyset-paginated list into the whole set, for a select that
 * must offer every entry of a small master (the categories and units of the
 * product form). It asks for the next page as soon as the previous one is in, and
 * it stays `isLoading` until the last page has arrived, so a select is never shown
 * with half of its options.
 */
export function useAllPages<T>(query: AllPagesQuery<T>): AllPages<T> {
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = query;

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage]);

  return {
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    isLoading: query.isLoading || (Boolean(hasNextPage) && !isError),
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
