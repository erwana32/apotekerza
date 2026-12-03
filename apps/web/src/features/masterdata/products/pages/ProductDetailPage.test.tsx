import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProductDetailPage } from "./ProductDetailPage";

const useProduct = vi.hoisted(() => vi.fn());
const useTaxRuleList = vi.hoisted(() => vi.fn());
const historyProps = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useProducts", () => ({ useProduct }));
vi.mock("@/features/masterdata/taxRules/hooks/useTaxRules", () => ({ useTaxRuleList }));
vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission: () => true }) }));
vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: (props: { entity: string; entityId: string }) => {
    historyProps(props);
    return <p>Riwayat produk</p>;
  },
}));

const id = "01a230ac-0000-7000-8000-0000000000a1";
const product = {
  id,
  code: "OB-PAR500MG",
  name: "Paracetamol 500 mg",
  productType: "drug" as const,
  drugClass: "otc" as const,
  requiresPrescription: false,
  tracksBatch: true,
  referenceCostAmount: "300.00",
  hetAmount: "600.00",
  buyPeriodDays: 0,
  minStock: "20.0000",
  isSold: true,
  categories: [
    { id: "c-flu", name: "Flu & Batuk" },
    { id: "c-bebas", name: "Obat Bebas" },
  ],
  units: [
    { id: "u1", unitId: "m-tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
    { id: "u2", unitId: "m-strip", unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
  ],
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-02T09:00:00Z",
  createdBy: { id: "u1", displayName: "Administrator" },
  updatedBy: { id: "u2", displayName: "Staf Apotek" },
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/masterdata/products/${id}`]}>
      <Routes>
        <Route path="/masterdata/products/:productId" element={<ProductDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProduct.mockReturnValue({ isLoading: false, isError: false, data: product });
  useTaxRuleList.mockReturnValue({ isLoading: false, isError: false, data: { items: [] } });
});

describe("ProductDetailPage", () => {
  it("shows the selling status next to the title, and no created/changed line or SKU subtitle", () => {
    renderPage();

    expect(screen.getAllByText("Dijual").length).toBeGreaterThan(0);
    expect(screen.queryByRole("region", { name: "Dibuat oleh dan diubah oleh" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^SKU OB-PAR500MG$/)).not.toBeInTheDocument();
  });

  it("renders the read-only form and the product history", () => {
    renderPage();

    expect(screen.getByLabelText("SKU")).toBeDisabled();
    expect(screen.getByLabelText("SKU")).toHaveValue("OB-PAR500MG");
    expect(screen.queryByRole("button", { name: /Simpan/ })).not.toBeInTheDocument();
    expect(screen.getByText("Riwayat produk")).toBeInTheDocument();
    expect(historyProps).toHaveBeenCalledWith({ entity: "product", entityId: id });
  });
});

describe("ProductDetailPage categories and units", () => {
  it("shows the categories as chips and the units by name, with nothing to change", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Informasi tambahan" }));
    const chips = screen.getByRole("list", { name: "kategori terpilih" });
    expect(chips).toHaveTextContent("Flu & Batuk");
    expect(chips).toHaveTextContent("Obat Bebas");
    expect(screen.queryByRole("button", { name: /Hapus kategori/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tambah kategori baru|Tambah satuan baru/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Umum" }));
    expect(screen.getByLabelText("Satuan terkecil")).toHaveDisplayValue("Tablet");
    expect(screen.getByLabelText("Satuan terkecil")).toBeDisabled();
    expect(screen.getByLabelText("Satuan tingkat 2")).toHaveDisplayValue("Strip");
  });

  it("opens without loading either master: it shows what the product itself carries", async () => {
    const user = userEvent.setup();
    // Neither master hook is mocked in this file, so a call to one would throw.
    renderPage();
    await user.click(screen.getByRole("tab", { name: "Informasi tambahan" }));
    expect(screen.getByRole("list", { name: "kategori terpilih" })).toBeInTheDocument();
  });

  it("shows a dash when the product has no category", async () => {
    const user = userEvent.setup();
    useProduct.mockReturnValue({ isLoading: false, isError: false, data: { ...product, categories: [] } });
    renderPage();
    await user.click(screen.getByRole("tab", { name: "Informasi tambahan" }));
    expect(screen.queryByRole("list", { name: "kategori terpilih" })).not.toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("ProductDetailPage tax rule failure", () => {
  it("shows the error instead of a wrong 'Tidak kena pajak'", () => {
    useTaxRuleList.mockReturnValue({ isLoading: false, isError: true, error: new Error("x"), data: undefined });
    renderPage();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByLabelText("Pajak")).not.toBeInTheDocument();
  });
});

