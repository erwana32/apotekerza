import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProductSearchField } from "./ProductSearchField";

const useProductList = vi.hoisted(() => vi.fn());
vi.mock("../hooks/useProducts", () => ({ useProductList }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const found = (name: string) => ({ id: name, code: name, name });
let loading = true;

beforeEach(() => {
  loading = true;
  useProductList.mockImplementation(({ search }: { search: string }) => ({
    isLoading: loading,
    isPlaceholderData: false,
    isError: false,
    data: loading ? undefined : { pages: [{ items: [found(search)] }] },
  }));
});

describe("ProductSearchField", () => {
  it("keeps an Enter that came before the results, and takes the next text apart from it", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const view = render(<ProductSearchField onPick={onPick} />);
    const box = screen.getByRole("combobox", { name: "Tambah produk" });

    await user.type(box, "AAA{Enter}");
    expect(box).toHaveValue("");
    await user.type(box, "BBB{Enter}");

    loading = false;
    view.rerender(<ProductSearchField onPick={onPick} />);
    expect(onPick.mock.calls.map(([product]) => product.name)).toEqual(["AAA", "BBB"]);
  });
});
