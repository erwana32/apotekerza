import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { ProductListPage } from "./ProductListPage";

const useProductList = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() =>
  vi.fn((permission: string) => permission === "masterdata.product.read"),
);

vi.mock("../hooks/useProducts", () => ({ useProductList }));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));

vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));

vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const products = [
  {
    id: "01a230ac-0000-7000-8000-0000000000a1",
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    barcode: "8991234567890",
    manufacturer: "Pabrik Contoh",
    productType: "drug" as const,
    drugClass: "otc" as const,
    requiresPrescription: false,
    tracksBatch: true,
    referenceCostAmount: "300.00",
    hetAmount: "600.00",
    minStock: "20.0000",
    buyPeriodDays: 30,
    rack: "A1",
    isSold: true,
    units: [
      { id: "u1", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { id: "u2", unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
      { id: "u3", unitName: "Box", conversionFactor: 100, sellingPriceAmount: "50000.00" },
    ],
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-01T09:00:00Z",
    updatedBy: { id: "u9", displayName: "Administrator" },
  },
  {
    id: "01a230ac-0000-7000-8000-0000000000a2",
    code: "UM-MAS",
    name: "Masker",
    productType: "general_goods" as const,
    requiresPrescription: false,
    tracksBatch: false,
    referenceCostAmount: "0.00",
    buyPeriodDays: 0,
    isSold: false,
    units: [{ id: "u4", unitName: "Pcs", conversionFactor: 1, sellingPriceAmount: "2000.00" }],
    createdAt: "2026-12-02T09:00:00Z",
    updatedAt: "2026-12-02T09:00:00Z",
  },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <ProductListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  useProductList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: products }], nextCursor: undefined },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
});

describe("ProductListPage", () => {
  it("shows units largest first and the factor-1 price as the main price", () => {
    renderPage();

    expect(screen.getByText("Box > Strip > Tablet")).toBeInTheDocument();
    expect(screen.getAllByText("Rp 500,00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Obat bebas").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tidak dijual").length).toBeGreaterThan(0);
  });

  it("sends search and the three filters to the server", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Cari produk"), "parasetamol");
    await user.selectOptions(screen.getByLabelText("Jenis"), "drug");
    await user.selectOptions(screen.getByLabelText("Golongan obat"), "otc");
    await user.selectOptions(screen.getByLabelText("Status"), "false");

    expect(useProductList).toHaveBeenLastCalledWith({
      search: "parasetamol",
      productType: "drug",
      drugClass: "otc",
      isSold: false,
    });
  });

  it("exports the loaded rows with the agreed columns", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    const [filename, header, rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("master-produk.csv");
    expect(header).toEqual([
      "Nama",
      "SKU",
      "Barcode",
      "Pabrik",
      "Satuan terkecil",
      "Semua satuan",
      "Harga pokok acuan",
      "HET",
      "Harga jual utama",
      "Rak",
      "Stok minimum",
      "Status",
      "Golongan obat",
      "Dibuat",
      "Diubah oleh",
    ]);
    expect(rows[0]).toEqual([
      "Paracetamol 500 mg",
      "OB-PAR500MG",
      "8991234567890",
      "Pabrik Contoh",
      "Tablet",
      "Box > Strip > Tablet",
      "300.00",
      "600.00",
      "500.00",
      "A1",
      "20.0000",
      "Dijual",
      "Obat bebas",
      expect.any(String),
      "Administrator",
    ]);
    expect(rows[1][11]).toBe("Tidak dijual");
    expect(rows[1][14]).toBe("Sistem");
  });

  it("hides write actions without masterdata.product.write", () => {
    hasPermission.mockImplementation((permission: string) => permission === "masterdata.product.read");
    renderPage();

    expect(screen.queryByText("Produk baru")).not.toBeInTheDocument();
    expect(screen.queryByText("Ubah")).not.toBeInTheDocument();
  });

  it("explains the empty list", () => {
    useProductList.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { pages: [{ items: [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    });
    renderPage();

    expect(screen.getByText(/Belum ada produk/)).toBeInTheDocument();
  });
});
