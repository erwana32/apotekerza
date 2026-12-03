import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { ProductCategoryFilter } from "./ProductCategoryFilter";

const useProductCategoryOptions = vi.hoisted(() => vi.fn());

vi.mock("@/features/masterdata/productCategories/hooks/useProductCategories", () => ({ useProductCategoryOptions }));

const items = [
  { id: "c-flu", name: "Flu & Batuk", isActive: true },
  { id: "c-lama", name: "Kategori Lama", isActive: false },
];

function loaded(overrides = {}) {
  return { items, isLoading: false, isError: false, error: null, refetch: vi.fn(), ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  useProductCategoryOptions.mockReturnValue(loaded());
});

describe("ProductCategoryFilter", () => {
  it("offers all categories and marks the inactive one in words", () => {
    render(<ProductCategoryFilter value="" onChange={vi.fn()} />);

    const offered = Array.from(screen.getByLabelText("Kategori").querySelectorAll("option")).map((o) => o.textContent);
    expect(offered).toEqual(["Semua", "Flu & Batuk", "Kategori Lama (nonaktif)"]);
  });

  it("reports the chosen id with its name, and null when Semua is chosen again", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<ProductCategoryFilter value="" onChange={onChange} />);

    await user.selectOptions(screen.getByLabelText("Kategori"), "c-flu");
    expect(onChange).toHaveBeenLastCalledWith({ id: "c-flu", name: "Flu & Batuk" });

    rerender(<ProductCategoryFilter value="c-flu" onChange={onChange} />);
    expect(screen.getByLabelText("Kategori")).toHaveValue("c-flu");
    await user.selectOptions(screen.getByLabelText("Kategori"), "");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("is disabled and says so while the categories load", () => {
    useProductCategoryOptions.mockReturnValue(loaded({ items: [], isLoading: true }));
    render(<ProductCategoryFilter value="" onChange={vi.fn()} />);

    expect(screen.getByLabelText("Kategori")).toBeDisabled();
    expect(screen.getByRole("option", { name: "Memuat kategori…" })).toBeInTheDocument();
  });

  it("shows the failure in Indonesian with a retry, and still lets the user leave the filter off", async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    useProductCategoryOptions.mockReturnValue(
      loaded({ items: [], isError: true, error: new ApiError("NETWORK_ERROR", 0), refetch }),
    );
    render(<ProductCategoryFilter value="" onChange={vi.fn()} />);

    expect(screen.getByLabelText("Kategori")).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
