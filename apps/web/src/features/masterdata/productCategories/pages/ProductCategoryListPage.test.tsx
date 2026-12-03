import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { ProductCategoryListPage } from "./ProductCategoryListPage";

const hasPermission = vi.hoisted(() => vi.fn((permission: string) => permission === "ms.category.write"));
const useList = vi.hoisted(() => vi.fn());
const createCall = vi.hoisted(() => vi.fn());
const updateCall = vi.hoisted(() => vi.fn());

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: (props: { entity: string }) => <div data-testid="history">{props.entity}</div>,
}));
vi.mock("../hooks/useProductCategories", () => ({
  useProductCategoryList: useList,
  useCreateProductCategory: () => ({ mutateAsync: createCall }),
  useUpdateProductCategory: () => ({ mutateAsync: updateCall }),
}));

const entry = {
  id: "01a230ac-0000-7000-8000-0000000000d1",
  name: "Contoh",
  isActive: true,
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <ProductCategoryListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockImplementation((permission: string) => permission === "ms.category.write");
  useList.mockReturnValue({
    data: { pages: [{ items: [entry] }] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
  createCall.mockImplementation(async (body: { name: string }) => ({ ...entry, name: body.name }));
});

describe("ProductCategoryListPage", () => {
  it("is titled Kategori produk and creates in the shared dialog with its own hint", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole("heading", { name: "Kategori produk" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Kategori produk baru" }));
    expect(screen.getByRole("dialog", { name: "Kategori produk baru" })).toBeInTheDocument();
    expect(screen.getByText("Pastikan kategori ini belum terdaftar.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nama/), "Baru");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(createCall).toHaveBeenCalledWith({ name: "Baru" }));
    expect(await screen.findByText("Kategori produk Baru disimpan.")).toBeInTheDocument();
  });

  it("shows the taken-name error (PRODUCT_CATEGORY_NAME_TAKEN) under the name", async () => {
    const user = userEvent.setup();
    createCall.mockRejectedValue(new ApiError("PRODUCT_CATEGORY_NAME_TAKEN", 409));
    renderPage();

    await user.click(screen.getByRole("button", { name: "Kategori produk baru" }));
    await user.type(screen.getByLabelText(/Nama/), "Contoh");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama kategori sudah terdaftar. Pakai nama lain.")).toBeInTheDocument();
  });

  it("shows the history of its own audit entity when an entry is edited", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ubah Contoh" }));
    expect(screen.getByTestId("history")).toHaveTextContent("product_category");
  });

  it("is read-only for a user who only holds ms.category.read", async () => {
    const user = userEvent.setup();
    hasPermission.mockImplementation((permission: string) => permission === "ms.category.read");
    renderPage();

    expect(screen.queryByRole("button", { name: "Kategori produk baru" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Lihat Contoh" }));
    expect(screen.getByRole("dialog", { name: "Detail kategori produk" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });
});
