import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Contact, CreateContactRequest, UpdateContactRequest } from "@/shared/api/types";
import { api, unwrap } from "@/shared/apiClient";
import { historyKeys } from "@/shared/history/useEntityHistory";

/** One page size for the contact list; the screen appends with LoadMore. */
/** The API serves at most 100 rows at a time; the list cuts its own pages from what is loaded (`usePagedRows`). */
const PAGE_SIZE = 100;

/** Server-side filters of ListContacts. PBF is filtered on loaded rows instead. */
export type ContactListParams = {
  search?: string;
  isSupplier?: boolean;
  isCustomer?: boolean;
  isActive?: boolean;
};

/** Every cache key of the contact resource lives here. */
export const contactKeys = {
  all: ["masterdata", "contacts"] as const,
  list: (params: ContactListParams) => [...contactKeys.all, "list", params] as const,
  detail: (contactId: string) => [...contactKeys.all, "detail", contactId] as const,
};

/** useContactList loads one cursor page at a time with server-side search. */
export function useContactList(params: ContactListParams) {
  return useInfiniteQuery({
    queryKey: contactKeys.list(params),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/masterdata/contacts", {
          params: {
            query: {
              limit: PAGE_SIZE,
              search: params.search?.trim() || undefined,
              isSupplier: params.isSupplier,
              isCustomer: params.isCustomer,
              isActive: params.isActive,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/** useContact loads one contact. */
export function useContact(contactId: string) {
  return useQuery({
    queryKey: contactKeys.detail(contactId),
    queryFn: async () =>
      unwrap(
        await api.GET("/api/v1/masterdata/contacts/{contactId}", {
          params: { path: { contactId } },
        }),
      ),
    enabled: Boolean(contactId),
  });
}

/** useCreateContact creates a supplier, a customer, or both. */
export function useCreateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateContactRequest) =>
      unwrap(await api.POST("/api/v1/masterdata/contacts", { body })),
    onSuccess: (contact: Contact) => {
      queryClient.setQueryData(contactKeys.detail(contact.id), contact);
      void queryClient.invalidateQueries({ queryKey: contactKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}

/** useUpdateContact replaces a contact; it is deactivated, never deleted. */
export function useUpdateContact(contactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateContactRequest) =>
      unwrap(
        await api.PUT("/api/v1/masterdata/contacts/{contactId}", {
          params: { path: { contactId } },
          body,
        }),
      ),
    onSuccess: (contact: Contact) => {
      queryClient.setQueryData(contactKeys.detail(contact.id), contact);
      void queryClient.invalidateQueries({ queryKey: contactKeys.all });
      void queryClient.invalidateQueries({ queryKey: historyKeys.all });
    },
  });
}
