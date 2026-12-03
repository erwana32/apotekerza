import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { ProductListPage } from "./ProductListPage";

const useProductList = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() =>
  vi.fn((permission: string) => permission === "ms.product.read"),
);

const useProductCategoryOptions = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useProducts", () => ({ useProductList }));
vi.mock("@/features/masterdata/productCategories/hooks/useProductCategories", () => ({ useProductCategoryOptions }));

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
    categories: [
      { id: "c-flu", name: "Flu & Batuk" },
      { id: "c-bebas", name: "Obat Bebas" },
    ],
    units: [
      { id: "u1", unitId: "m-tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { id: "u2", unitId: "m-strip", unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
      { id: "u3", unitId: "m-box", unitName: "Box", conversionFactor: 100, sellingPriceAmount: "50000.00" },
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
    categories: [],
    units: [{ id: "u4", unitId: "m-pcs", unitName: "Pcs", conversionFactor: 1, sellingPriceAmount: "2000.00" }],
    createdAt: "2026-12-02T09:00:00Z",
    updatedAt: "2026-12-02T09:00:00Z",
  },
];

function renderPage(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/masterdata/products", state }]}>
      <ProductListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  hasPermission.mockReturnValue(true);
  useProductCategoryOptions.mockReturnValue({
    items: [
      { id: "c-flu", name: "Flu & Batuk", isActive: true },
      { id: "c-bebas", name: "Obat Bebas", isActive: true },
      { id: "c-lama", name: "Kategori Lama", isActive: false },
    ],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  });
  useProductList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: products }], nextCursor: undefined },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
});

describe("ProductListPage after a save", () => {
  it("shows the message the form handed over and can close it", async () => {
    const user = userEvent.setup();
    renderPage({ notice: 'Produk "Paracetamol 500 mg" disimpan.' });

    expect(screen.getByRole("status")).toHaveTextContent('Produk "Paracetamol 500 mg" disimpan.');
    await user.click(screen.getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows nothing when the list is opened normally", () => {
    renderPage();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("ProductListPage row numbers", () => {
  it("counts the rows from 1 in the first column", () => {
    renderPage();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.querySelector("td")?.textContent)).toEqual(["1", "2"]);
  });
});

describe("ProductListPage columns", () => {
  const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);

  it("starts with the row number and the eight everyday columns (the SKU is under the name), not all seventeen", () => {
    renderPage();
    expect(headers()).toEqual([
      "No.",
      "Nama",
      "Pabrik",
      "Semua satuan",
      "Harga jual utama",
      "Rak",
      "Status",
      "Golongan obat",
      "Aksi",
    ]);
  });

  it("shows the SKU under the name, and in a column of its own only when that column is on", async () => {
    const user = userEvent.setup();
    renderPage();
    const nameCell = screen.getByRole("link", { name: "Paracetamol 500 mg" }).closest("td");
    expect(nameCell).toHaveTextContent("OB-PAR500MG");

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    await user.click(screen.getByRole("checkbox", { name: "SKU" }));
    expect(headers()).toContain("SKU");
    expect(screen.getByRole("link", { name: "Paracetamol 500 mg" }).closest("td")).not.toHaveTextContent("OB-PAR500MG");
    expect(screen.getAllByText("OB-PAR500MG")).toHaveLength(1);
  });

  it("adds a column from the table settings and remembers the choice", async () => {
    const user = userEvent.setup();
    const first = renderPage();

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    await user.click(screen.getByRole("checkbox", { name: "Barcode" }));
    expect(headers()).toContain("Barcode");
    expect(screen.getByText("8991234567890")).toBeInTheDocument();

    first.unmount();
    renderPage();
    expect(headers()).toContain("Barcode");
  });

  it("lists every column, with the number, the name, and the action locked on", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    const menu = screen.getByRole("group", { name: "Kolom yang ditampilkan" });
    expect(within(menu).getAllByRole("checkbox")).toHaveLength(19); // 18 columns and "Pilih semua"
    for (const name of ["No. selalu tampil", "Nama selalu tampil", "Aksi selalu tampil"]) {
      const locked = within(menu).getByRole("checkbox", { name });
      expect(locked).toBeChecked();
      expect(locked).toBeDisabled();
    }
  });

  it("shows or hides every optional column with Pilih semua", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    const all = screen.getByRole("checkbox", { name: /Pilih semua/ });
    expect(all).toHaveProperty("indeterminate", true); // nine of seventeen are on at first
    expect(screen.getByText("6 dari 15")).toBeInTheDocument();

    await user.click(all);
    expect(headers()).toHaveLength(18);
    expect(all).toBeChecked();
    expect(screen.getByText("15 dari 15")).toBeInTheDocument();

    await user.click(all);
    expect(headers()).toEqual(["No.", "Nama", "Aksi"]);
    expect(all).not.toBeChecked();
  });

  it("can go back to the defaults", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    await user.click(screen.getByRole("checkbox", { name: "Pabrik" }));
    expect(headers()).not.toContain("Pabrik");
    await user.click(screen.getByRole("button", { name: "Kembalikan bawaan" }));
    expect(headers()).toContain("Pabrik");
  });

  it("closes the dialog with Escape", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    expect(screen.getByRole("group", { name: "Kolom yang ditampilkan" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Kolom yang ditampilkan" })).not.toBeInTheDocument();
  });

  it("keeps every column in the CSV export whatever is on screen", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));
    expect(vi.mocked(downloadCsv).mock.calls[0][1]).toHaveLength(16);
  });
});

describe("ProductListPage category filter and column", () => {
  it("sends the chosen category to the server and shows it as a chip that can be removed", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    // user-event matches an option by value or innerHTML ("Flu &amp; Batuk"), so a name with & is picked by value.
    await user.selectOptions(screen.getByLabelText("Kategori"), "c-flu");
    expect(useProductList).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: "c-flu" }));
    await user.click(screen.getByRole("button", { name: "Selesai" }));

    expect(screen.getByText("Kategori: Flu & Batuk")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Filter, 1 aktif/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Hapus filter Kategori: Flu & Batuk|Kategori: Flu & Batuk/ }));
    expect(useProductList).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: undefined }));
    expect(screen.queryByText("Kategori: Flu & Batuk")).not.toBeInTheDocument();
  });

  it("offers every category, with the inactive one marked, because products keep an inactive category", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const offered = Array.from(screen.getByLabelText("Kategori").querySelectorAll("option")).map(
      (option) => option.textContent,
    );
    expect(offered).toEqual(["Semua", "Flu & Batuk", "Obat Bebas", "Kategori Lama (nonaktif)"]);
  });

  it("starts the list again from the first page, and the empty state says nothing matched, when the filter leaves no product", async () => {
    const user = userEvent.setup();
    renderPage();
    useProductList.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { pages: [{ items: [] }] },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    });

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Kategori"), "c-bebas");
    await user.click(screen.getByRole("button", { name: "Selesai" }));

    expect(await screen.findByText("Tidak ada produk yang cocok.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hapus pencarian dan filter" }));
    expect(useProductList).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: undefined }));
  });

  it("does not show the field, and never loads the categories, without ms.category.read", async () => {
    const user = userEvent.setup();
    hasPermission.mockImplementation((permission: string) => permission !== "ms.category.read");
    renderPage();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.getByLabelText("Jenis")).toBeInTheDocument();
    expect(screen.queryByLabelText("Kategori")).not.toBeInTheDocument();
    expect(useProductCategoryOptions).not.toHaveBeenCalled();
  });

  it("loads the categories only when the Filter dialog is opened", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(useProductCategoryOptions).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(useProductCategoryOptions).toHaveBeenCalled();
  });

  it("has a Kategori column that is off at first, and shows the names or a dash once it is on", async () => {
    const user = userEvent.setup();
    renderPage();
    const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers()).not.toContain("Kategori");

    await user.click(screen.getByRole("button", { name: "Atur kolom tabel" }));
    await user.click(screen.getByRole("checkbox", { name: "Kategori" }));

    expect(headers()).toContain("Kategori");
    const rows = screen.getAllByRole("row").slice(1);
    const cell = (row: HTMLElement) => within(row).getAllByRole("cell")[headers().indexOf("Kategori")].textContent;
    expect(cell(rows[0])).toBe("Flu & Batuk, Obat Bebas");
    expect(cell(rows[1])).toBe("—");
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
    await user.click(screen.getByRole("button", { name: "Filter" }));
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
      "Kategori",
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
      "Flu & Batuk, Obat Bebas",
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
    expect(rows[1][4]).toBe(""); // a product without a category has an empty cell, never "undefined"
    expect(rows[1][12]).toBe("Tidak dijual");
    expect(rows[1][15]).toBe("Sistem");
  });

  it("hides write actions without ms.product.write", () => {
    hasPermission.mockImplementation((permission: string) => permission === "ms.product.read");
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
