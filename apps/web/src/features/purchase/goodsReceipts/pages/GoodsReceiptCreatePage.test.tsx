import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { GoodsReceiptCreatePage } from "./GoodsReceiptCreatePage";

const mutateAsync = vi.hoisted(() => vi.fn());
const useProductList = vi.hoisted(() => vi.fn());
const previewNow = vi.hoisted(() => vi.fn());

const amounts = vi.hoisted(() => ({
  lines: [{ discountAmount: "0.00", taxRatePercent: "11.00", taxAmount: "16500.00", totalAmount: "166500.00" }],
  subtotalAmount: "150000.00",
  discountAmount: "0.00",
  taxAmount: "16500.00",
  totalAmount: "166500.00",
}));

vi.mock("../hooks/useGoodsReceipts", () => ({
  useReceiveGoods: () => ({ mutateAsync }),
  useReceiptPreview: (request: string) => ({ data: request ? amounts : undefined, isError: false }),
  usePreviewNow: () => ({ mutateAsync: previewNow, isPending: false }),
}));

vi.mock("@/shared/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u1", companyId: "c1" }, hasPermission: () => true }),
}));

const createContact = vi.hoisted(() => vi.fn());

vi.mock("@/features/masterdata/contacts/hooks/useContacts", () => ({
  useCreateContact: () => ({ mutateAsync: createContact, isPending: false }),
}));

vi.mock("@/features/masterdata/warehouses/hooks/useWarehouses", () => ({
  useWarehouseList: () => ({ data: { pages: [{ items: [{ id: "w1", name: "Gudang Depan", isDefault: true }] }] } }),
}));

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
  window.localStorage.clear();
  useProductList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: [product] }] },
  });
  previewNow.mockResolvedValue(amounts);
  mutateAsync.mockResolvedValue({ receipt: { id: "r1", documentNumber: "PB/2027/01/00001" }, replayed: false });
});

async function addProduct(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("combobox", { name: "Tambah produk" }), "obat");
  await user.keyboard("{Enter}");
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("combobox", { name: "Pemasok" }));
  await user.click(screen.getByRole("option", { name: "PBF Contoh" }));
  await user.type(screen.getByLabelText("Tempo pembayaran"), "30");
  await addProduct(user);
  await user.selectOptions(screen.getByLabelText("Satuan"), "box");
  await user.type(screen.getByLabelText("Jumlah"), "2");
  await user.type(screen.getByLabelText("Harga satuan"), "75000");
}

function renderPage() {
  return render(
    <MemoryRouter>
      <GoodsReceiptCreatePage />
    </MemoryRouter>,
  );
}

describe("GoodsReceiptCreatePage", () => {
  it("shows the server's amounts, confirms, then posts decimal strings", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), " B-001 ");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");

    expect(screen.getByText("200 Tablet")).toBeInTheDocument();
    expect(screen.getByText("TOTAL Rp 166.500,00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(mutateAsync).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: "Simpan penerimaan barang?" });
    expect(dialog).toHaveTextContent("Rp 166.500,00");
    await user.click(within(dialog).getByRole("button", { name: "Ya, simpan" }));

    expect(mutateAsync).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      supplierId: "s1",
      supplierReference: undefined,
      taxMode: "excluded",
      taxAmount: undefined,
      discountType: "percent",
      discountValue: undefined,
      otherCostAmount: undefined,
      cashbackAmount: undefined,
      orderReference: undefined,
      receiptDate: expect.any(String),
      invoiceDate: expect.any(String),
      warehouseId: undefined,
      notes: undefined,
      paymentMethod: "credit",
      termDays: 30,
      lines: [
        {
          productId: "p1",
          unitId: "box",
          quantity: "2",
          unitPrice: "75000.00",
          discountType: "percent",
          discountValue: "0",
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
    await user.click(await screen.findByRole("button", { name: "Ya, simpan" }));
    expect(screen.getByText("Batch ini sudah kedaluwarsa dan tidak bisa diterima.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(await screen.findByRole("button", { name: "Ya, simpan" }));
    expect(mutateAsync.mock.calls[1][0].clientRequestId).toBe(mutateAsync.mock.calls[0][0].clientRequestId);
  });

  it("still warns before leaving after the confirmation is closed", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), "B-001");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(await screen.findByRole("button", { name: "Periksa lagi" }));

    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);

    expect(leaving.defaultPrevented).toBe(true);
  });

  it("moves to the next field on Enter without saving", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);

    await user.type(screen.getByLabelText("Nomor batch"), "B-001{Enter}");

    expect(screen.getByLabelText("Jumlah")).toHaveFocus();
    expect(screen.queryByText("Tanggal kedaluwarsa wajib diisi untuk produk ini.")).not.toBeInTheDocument();
  });

  it("keeps the input when the screen is left and offers it again", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPage();
    await fill(user);
    unmount();

    renderPage();
    const dialog = screen.getByRole("dialog", { name: "Lanjutkan isian sebelumnya?" });
    expect(within(dialog).getByRole("button", { name: "Lanjutkan" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Lanjutkan" }));

    expect(screen.getByLabelText("Jumlah")).toHaveValue("2");
    expect(screen.getByLabelText("Pemasok")).toHaveValue("PBF Contoh");
  });

  it("forgets the input on Buang", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPage();
    await fill(user);
    unmount();

    const second = renderPage();
    await user.click(screen.getByRole("button", { name: "Buang" }));
    second.unmount();
    renderPage();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("searches the supplier by typing and picks with Enter", async () => {
    const user = userEvent.setup();
    renderPage();
    const supplier = screen.getByRole("combobox", { name: "Pemasok" });

    await user.type(supplier, "zzz");
    expect(screen.getByText("Tidak ada yang cocok.")).toBeInTheDocument();
    await user.clear(supplier);
    await user.type(supplier, "contoh{Enter}");

    expect(supplier).toHaveValue("PBF Contoh");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("adds a supplier from the form and selects it", async () => {
    createContact.mockResolvedValue({ id: "s1" });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Tambah pemasok baru" }));
    const dialog = screen.getByRole("dialog", { name: "Tambah pemasok" });
    await user.type(within(dialog).getByLabelText("Nama pemasok"), " PBF Baru ");
    await user.click(within(dialog).getByRole("button", { name: "Simpan" }));

    expect(createContact).toHaveBeenCalledWith({
      name: "PBF Baru",
      phone: undefined,
      isSupplier: true,
      isCustomer: false,
      isPbf: false,
      isActive: true,
    });
    expect(screen.getByLabelText("Pemasok")).toHaveValue("PBF Contoh");
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("needs no term when paid in cash", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), "B-001");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");
    await user.selectOptions(screen.getByLabelText("Jenis pembayaran"), "cash");

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await user.click(await screen.findByRole("button", { name: "Ya, simpan" }));

    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ paymentMethod: "cash" });
    expect(mutateAsync.mock.calls[0][0].termDays).toBeUndefined();
  });

  it("does not pick from the previous search while the new one is on its way", async () => {
    useProductList.mockReturnValue({
      isLoading: false,
      isError: false,
      isPlaceholderData: true,
      data: { pages: [{ items: [product] }] },
    });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole("combobox", { name: "Tambah produk" }), "amox{Enter}");

    expect(screen.queryByRole("group", { name: /Obat Uji/ })).not.toBeInTheDocument();
  });

  it("names the products and the date before saving", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user);
    await user.type(screen.getByLabelText("Nomor batch"), "B-001");
    await user.type(screen.getByLabelText("Tanggal kedaluwarsa"), "2099-03-31");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const dialog = await screen.findByRole("dialog", { name: "Simpan penerimaan barang?" });
    expect(dialog).toHaveTextContent("2 Box Obat Uji");
    expect(dialog).toHaveTextContent("Diterima tanggal");
  });

  it("needs a supplier and at least one product", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(screen.getByText("Pilih pemasok.")).toBeInTheDocument();
    expect(screen.getByText("Tambahkan minimal satu barang.")).toBeInTheDocument();
  });
});
