import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { GoodsReceiptCreatePage } from "./GoodsReceiptCreatePage";

const mutateAsync = vi.hoisted(() => vi.fn());
const useProductList = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useGoodsReceipts", () => ({ useReceiveGoods: () => ({ mutateAsync }) }));

vi.mock("../hooks/useSuppliers", () => ({
  useSuppliers: () => ({
    suppliers: [{ id: "s1", name: "PBF Contoh", isActive: true }],
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/features/masterdata/products/hooks/useProducts", () => ({ useProductList }));

vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const product = {
  id: "p1",
  code: "OB-UJI",
  name: "Obat Uji",
  tracksBatch: true,
  units: [
    { id: "u-1", unitId: "tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "0.00" },
    { id: "u-2", unitId: "box", unitName: "Box", conversionFactor: 100, sellingPriceAmount: "0.00" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  useProductList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: [product] }] },
  });
  mutateAsync.mockResolvedValue({ receipt: { id: "r1", documentNumber: "PB/2027/01/00001" }, replayed: false });
});

async function addProduct(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Tambah produk" }));
  await user.click(screen.getByRole("button", { name: /Obat Uji/ }));
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText("Pemasok"), "s1");
  await addProduct(user);
  await user.selectOptions(screen.getByLabelText("Satuan"), "box");
  await user.type(screen.getByLabelText("Jumlah"), "2");
  await user.type(screen.getByLabelText("Total harga"), "150000");
}

function renderPage() {
  return render(
    <MemoryRouter>
      <GoodsReceiptCreatePage />
    </MemoryRouter>,
  );
}

describe("GoodsReceiptCreatePage", () => {
  it("previews the stock and price, confirms, then posts decimal strings", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), " B-001 ");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");

    expect(screen.getByText("200 Tablet · Rp 75.000,00 per Box")).toBeInTheDocument();
    expect(screen.getByText("Total: Rp 150.000,00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(mutateAsync).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Simpan penerimaan barang?" });
    await user.click(within(dialog).getByRole("button", { name: "Ya, simpan" }));

    expect(mutateAsync).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      supplierId: "s1",
      supplierReference: undefined,
      lines: [
        {
          productId: "p1",
          unitId: "box",
          quantity: "2",
          totalAmount: "150000.00",
          batchNumber: "B-001",
          expiryDate: "2099-03-31",
        },
      ],
    });
  });

  it("requires the batch number and expiry date of a batch-tracked product", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(screen.getByText("Nomor batch wajib diisi untuk produk ini.")).toBeInTheDocument();
    expect(screen.getByText("Tanggal kedaluwarsa wajib diisi untuk produk ini.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a server error on the line it names and keeps the request id for the retry", async () => {
    mutateAsync.mockRejectedValueOnce(new ApiError("BATCH_EXPIRED", 422, { field: "lines[0].expiryDate" }));
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), "B-001");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(screen.getByRole("button", { name: "Ya, simpan" }));
    expect(screen.getByText("Batch ini sudah kedaluwarsa dan tidak bisa diterima.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(screen.getByRole("button", { name: "Ya, simpan" }));
    expect(mutateAsync.mock.calls[1][0].clientRequestId).toBe(mutateAsync.mock.calls[0][0].clientRequestId);
  });

  it("still warns before leaving after the confirmation is closed", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), "B-001");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(screen.getByRole("button", { name: "Periksa lagi" }));

    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);

    expect(leaving.defaultPrevented).toBe(true);
  });

  it("needs a supplier and at least one product", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(screen.getByText("Pilih pemasok.")).toBeInTheDocument();
    expect(screen.getByText("Tambahkan minimal satu barang.")).toBeInTheDocument();
  });
});
