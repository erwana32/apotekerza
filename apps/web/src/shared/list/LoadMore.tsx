import { Button } from "@/shared/ui/Button";

export type LoadMoreProps = {
  /** `true` while the API returned a `nextCursor`. */
  hasMore: boolean;
  isLoading: boolean;
  onClick: () => void;
};

/**
 * LoadMore is the shared cursor control of every list view: it appends the next
 * page and disappears on the last page. The API is keyset-paginated, so there
 * are no page numbers.
 */
export function LoadMore({ hasMore, isLoading, onClick }: LoadMoreProps) {
  if (!hasMore) {
    return null;
  }
  return (
    <div className="mt-4 flex justify-center print:hidden">
      <Button variant="secondary" onClick={onClick} disabled={isLoading}>
        {isLoading ? "Memuat…" : "Muat lebih banyak"}
      </Button>
    </div>
  );
}
