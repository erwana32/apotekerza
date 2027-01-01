import { useEffect } from "react";

import { useContactList } from "@/features/masterdata/contacts/hooks/useContacts";

/** useSuppliers loads every supplier, page after page, for a select. */
export function useSuppliers(isActive?: boolean) {
  const query = useContactList({ isSupplier: true, isActive });
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  return {
    suppliers: query.data?.pages.flatMap((page) => page.items) ?? [],
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
