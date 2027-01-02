import { useEffect, useId, useState, type KeyboardEvent, type Ref } from "react";

import type { Product } from "@/shared/api/types";
import { cn } from "@/shared/cn";
import { ListError } from "@/shared/list/ListError";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Spinner } from "@/shared/ui/Spinner";
import { useDebouncedValue } from "@/shared/useDebouncedValue";

import { useProductList } from "../hooks/useProducts";

const SHOWN = 8;

/**
 * ProductSearchField adds a product to the lines of a document (goods receipt,
 * sale): type a name, SKU, or barcode, choose with the arrows and Enter, and the
 * product becomes a line. Enter never saves the document from here.
 */
export function ProductSearchField({
  onPick,
  disabled,
  autoFocus,
  inputRef,
  className,
}: {
  onPick: (product: Product) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  /** To give the focus back to the search. */
  inputRef?: Ref<HTMLInputElement>;
  /** Replaces the narrow width of the row under document lines. */
  className?: string;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const debounced = useDebouncedValue(search);
  const query = useProductList({ search: debounced, sort: "name" });
  const products = (query.data?.pages.flatMap((page) => page.items) ?? []).slice(0, SHOWN);
  const open = search.trim() !== "";
  // Results of an older text must not be picked by a fast Enter: while a new
  // search is on its way the query still holds the previous rows.
  const ready = debounced === search && !query.isLoading && !query.isPlaceholderData && !query.isError;

  /**
   * Texts entered with Enter before their results came, as from a barcode
   * scanner. Each is looked up apart from the box, which is free for the next.
   */
  const [queue, setQueue] = useState<string[]>([]);
  // With nothing queued this is the same search as above, so nothing extra is asked.
  const queued = useProductList({ search: queue[0] ?? debounced, sort: "name" });

  const pick = (product: Product) => {
    setSearch("");
    setActive(0);
    onPick(product);
  };

  useEffect(() => {
    if (queue.length === 0 || queued.isLoading || queued.isPlaceholderData) {
      return;
    }
    const matches = queued.data?.pages.flatMap((page) => page.items) ?? [];
    setQueue(queue.slice(1));
    // It is taken only when there is no doubt which one; otherwise it goes back
    // to the box to be chosen, unless something else was typed there.
    if (!queued.isError && matches.length === 1) {
      onPick(matches[0]);
    } else {
      setSearch((current) => current || queue[0]);
    }
  }, [queue, queued.isLoading, queued.isPlaceholderData, queued.isError, queued.data, onPick]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && ready && products[active]) {
        pick(products[active]);
      } else if (open && !ready) {
        setQueue([...queue, search]);
        setSearch("");
        setActive(0);
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => Math.max(0, Math.min(index + step, products.length - 1)));
    } else if (event.key === "Escape") {
      setSearch("");
    }
  };

  return (
    <div className={cn("relative max-w-xs", className)}>
      <Label htmlFor={id} className="md:sr-only">
        Tambah produk
      </Label>
      <Input
        id={id}
        ref={inputRef}
        autoFocus={autoFocus}
        className="mt-1"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && products[active] ? `${id}-${products[active].id}` : undefined}
        value={search}
        disabled={disabled}
        placeholder="Pilih produk (nama, SKU, barcode)"
        autoComplete="off"
        onChange={(event) => {
          setSearch(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="absolute top-full right-0 left-0 z-20 mt-1 rounded-lg border border-line bg-surface shadow-md">
          {query.isError ? (
            <ListError error={query.error} onRetry={() => void query.refetch()} />
          ) : !ready ? (
            <Spinner label="Mencari produk…" />
          ) : products.length === 0 ? (
            <p className="px-3 py-2 text-sm text-ink-muted">Tidak ada produk yang cocok.</p>
          ) : (
            <ul id={`${id}-list`} role="listbox" aria-label="Hasil pencarian produk">
              {products.map((product, index) => (
                <li
                  key={product.id}
                  id={`${id}-${product.id}`}
                  role="option"
                  aria-selected={index === active}
                  className={cn("cursor-pointer px-3 py-1.5", index === active && "bg-brand-pink-tint")}
                  onMouseEnter={() => setActive(index)}
                  // Before the input loses focus.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(product)}
                >
                  <span className="block text-sm text-ink">{product.name}</span>
                  <span className="block text-xs text-ink-muted">{product.code}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
