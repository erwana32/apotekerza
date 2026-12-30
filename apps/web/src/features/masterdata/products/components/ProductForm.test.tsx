import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import type { MasterOption } from "../productMasters";
import { defaultProductFormValues, type ProductFormValues } from "../schemas/productFormSchema";

import { ProductForm, type ProductFormProps } from "./ProductForm";

const searchProductCodes = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useProducts", () => ({ searchProductCodes }));

/** The id the tests give a unit of the master; the same name is always the same unit. */
function unit(name: string): string {
  return `u-${name.toLowerCase()}`;
}

const UNIT_OPTIONS: MasterOption[] = ["Tablet", "Strip", "Box", "Pcs", "Kapsul"].map((name) => ({
  id: unit(name),
  name,
  isActive: true,
}));

const CATEGORY_OPTIONS: MasterOption[] = [
  { id: "c-flu", name: "Flu & Batuk", isActive: true },
  { id: "c-bebas", name: "Obat Bebas", isActive: true },
  { id: "c-vit", name: "Vitamin", isActive: true },
  { id: "c-herbal", name: "Herbal", isActive: true },
  { id: "c-lama", name: "Kategori Lama", isActive: false },
];

const RACK_OPTIONS: MasterOption[] = [
  { id: "r-utama", name: "Rak Utama", isActive: true },
  { id: "r-samping", name: "Rak Samping", isActive: false },
];

const TAX_RULES = [{ id: "t1", name: "PPN 11%", ratePercent: "11.00", isActive: true, createdAt: "", updatedAt: "" }];

function renderForm(
  overrides: Partial<ProductFormValues> = {},
  onSubmit = vi.fn().mockResolvedValue(undefined),
  mode: "create" | "edit" = "create",
  extra: Partial<ProductFormProps> = {},
) {
  render(
    <ProductForm
      mode={mode}
      taxRules={TAX_RULES}
      categoryOptions={CATEGORY_OPTIONS}
      unitOptions={UNIT_OPTIONS}
      rackOptions={RACK_OPTIONS}
      defaultValues={{ ...defaultProductFormValues, ...overrides }}
      onSubmit={onSubmit}
      {...extra}
    />,
  );
  return onSubmit;
}

beforeEach(() => {
  vi.clearAllMocks();
  searchProductCodes.mockResolvedValue({ codes: [] });
});

describe("ProductForm SKU", () => {
  it("fills once from the name on blur, then regenerates only on demand", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Nama produk"), "Paracetamol 500 mg");
    await user.tab();
    const sku = screen.getByLabelText("SKU");
    await waitFor(() => expect(sku).toHaveValue("OB-PAR500MG"));

    await user.clear(screen.getByLabelText("Nama produk"));
    await user.type(screen.getByLabelText("Nama produk"), "Vitamin C 100 mg");
    await user.tab();
    expect(sku).toHaveValue("OB-PAR500MG");

    await user.click(screen.getByRole("button", { name: "Buatkan SKU" }));
    await waitFor(() => expect(sku).toHaveValue("OB-VITC100MG"));
  });

  it("uses the collision resolver through the generated-client search", async () => {
    searchProductCodes.mockResolvedValue({ codes: ["OB-PAR500MG", "OB-PAR500MG-2"] });
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Nama produk"), "Paracetamol 500 mg");
    await user.tab();

    await waitFor(() => expect(screen.getByLabelText("SKU")).toHaveValue("OB-PAR500MG-3"));
    expect(searchProductCodes).toHaveBeenCalled();
  });

  it("never overwrites a SKU the user typed", async () => {
    const user = userEvent.setup();
    renderForm({ code: "OB-MANUAL" });

    await user.type(screen.getByLabelText("Nama produk"), "Paracetamol 500 mg");
    await user.tab();
    expect(screen.getByLabelText("SKU")).toHaveValue("OB-MANUAL");
    expect(screen.getByRole("button", { name: "Buatkan SKU" })).toBeDisabled();
  });

  it("has no generator in edit mode", () => {
    renderForm({ code: "OB-PAR500MG" }, vi.fn(), "edit");
    expect(screen.queryByRole("button", { name: "Buatkan SKU" })).not.toBeInTheDocument();
  });

  it("places PRODUCT_CODE_TAKEN under the SKU field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("PRODUCT_CODE_TAKEN", 409));
    renderForm(
      {
        code: "OB-PAR500MG",
        name: "Paracetamol 500 mg",
        drugClass: "otc",
        units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
      },
      onSubmit,
    );

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("SKU sudah dipakai produk lain. Pakai SKU yang berbeda atau pilih Buatkan SKU.")).toBeInTheDocument();
    expect(screen.getByLabelText("SKU")).toHaveAttribute("aria-describedby", "product-code-error");
  });
});

describe("ProductForm units", () => {
  it("adds tiered units and keeps decimal prices as strings", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      referenceCostAmount: "300.00",
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    await user.click(screen.getByRole("button", { name: "Tambah satuan" }));
    await user.selectOptions(screen.getByLabelText("Satuan tingkat 2"), "Strip");
    await user.clear(screen.getByLabelText("Faktor konversi tingkat 2"));
    await user.type(screen.getByLabelText("Faktor konversi tingkat 2"), "10");
    expect(screen.getByText("1 Strip = 10 Tablet")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Harga jual tingkat 2"));
    await user.type(screen.getByLabelText("Harga jual tingkat 2"), "5000");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].units).toEqual([
      { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ]);
  });

  it("does not offer a unit that another row already uses, and offers it again once that row lets go", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    await user.click(screen.getByRole("button", { name: "Tambah satuan" }));
    const second = screen.getByLabelText("Satuan tingkat 2");
    const offered = Array.from(second.querySelectorAll("option")).map((option) => option.textContent);
    expect(offered).toEqual(["Pilih satuan…", "Strip", "Box", "Pcs", "Kapsul"]);
    expect(offered).not.toContain("Tablet");

    // The first row can still change its own unit, and then Tablet is free for the second.
    await user.selectOptions(screen.getByLabelText("Satuan terkecil"), "Pcs");
    expect(Array.from(second.querySelectorAll("option")).map((option) => option.textContent)).toContain("Tablet");
  });

  it("shows a unit used twice next to the second row when the values already carry it", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      units: [
        { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: unit("Tablet"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
      ],
    });

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText(messageForCode("UNIT_NAME_DUPLICATE"))).toBeInTheDocument();
    expect(screen.getByLabelText("Satuan tingkat 2")).toHaveAttribute("aria-describedby", "unit-select-error-1");
    expect(screen.getByLabelText("Satuan tingkat 2")).toBeInvalid();
  });

  it("asks for a unit on every row", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ code: "OB-PAR500MG", name: "Paracetamol 500 mg", drugClass: "otc" });

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Satuan wajib dipilih.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("requires exactly one smallest unit and unique factors", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      units: [{ unitId: unit("Strip"), conversionFactor: 2, sellingPriceAmount: "5000.00" }],
    });

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Harus ada satu satuan dengan faktor 1.")).toBeInTheDocument();
  });

  it("rejects a unit price above HET times its factor on the right row", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      referenceCostAmount: "300.00",
      hetAmount: "600.00",
      units: [
        { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "7000.00" },
      ],
    });

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const message = messageForCode("PRICE_EXCEEDS_HET");
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Harga jual tingkat 2")).toHaveAttribute(
      "aria-describedby",
      "unit-price-error-1",
    );
  });

  it("locks the smallest unit after SMALLEST_UNIT_LOCKED", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("SMALLEST_UNIT_LOCKED", 409));
    renderForm(
      {
        code: "OB-PAR500MG",
        name: "Paracetamol 500 mg",
        drugClass: "otc",
        units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
      },
      onSubmit,
      "edit",
    );

    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    expect(await screen.findByText(messageForCode("SMALLEST_UNIT_LOCKED"))).toBeInTheDocument();
    expect(screen.getByLabelText("Satuan terkecil")).toBeDisabled();
  });
});

describe("ProductForm prices and purchase rules", () => {
  const priced = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    referenceCostAmount: "300.00",
    units: [
      { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ],
  };

  it("shows cost, profit, margin, and markup per unit from the reference cost", async () => {
    const user = userEvent.setup();
    renderForm(priced);
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    expect(screen.getByRole("columnheader", { name: "Harga pokok" })).toBeInTheDocument();
    expect(screen.getByText("Rp 200,00")).toBeInTheDocument(); // Tablet profit
    expect(screen.getByText("Rp 2.000,00")).toBeInTheDocument(); // Strip profit: 5000 - 300 x 10
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("40");
    expect(screen.getByLabelText("% Markup terkecil")).toHaveValue("66,67");
    expect(screen.getByLabelText("% Margin tingkat 2")).toHaveValue("40");
  });

  it("shows a dash when a unit's selling price is zero", async () => {
    const user = userEvent.setup();
    renderForm({
      ...priced,
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "0.00" }],
    });
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("");
  });

  it("hides and clears HET for Barang umum", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ ...priced, productType: "general_goods", hetAmount: "600.00" });

    expect(screen.queryByLabelText(/HET/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].hetAmount).toBe("");
  });

  it("says \"satuan terkecil\" while the smallest unit has no name yet", () => {
    renderForm();
    expect(screen.getByText("Harga pokok acuan (per satuan terkecil)")).toBeInTheDocument();
    expect(screen.getByText("HET (per satuan terkecil)")).toBeInTheDocument();
    expect(screen.getByLabelText("Stok minimum (satuan terkecil)")).toBeInTheDocument();
  });

  it("shows the smallest unit name next to min/max and rejects max below min", async () => {
    const user = userEvent.setup();
    renderForm({ ...priced, minStock: "20", maxStock: "10" });

    expect(screen.getByLabelText("Stok minimum (Tablet)")).toBeInTheDocument();
    expect(screen.getByText(/0 berarti 30 hari\./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(
      await screen.findByText("Stok maksimal tidak boleh lebih kecil dari stok minimal."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Stok maksimal (Tablet)")).toHaveAttribute(
      "aria-describedby",
      "product-max-stock-error",
    );
  });

  it("turns the prescription switch on for a controlled class and lets it be turned off", async () => {
    const user = userEvent.setup();
    renderForm(priced);
    const required = screen.getByLabelText("Memerlukan resep");
    expect(screen.queryByText("Obat ini memerlukan resep")).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Golongan obat"), "narcotic");
    expect(required).toBeChecked();
    expect(required).toBeEnabled();

    await user.click(screen.getByText("Memerlukan resep"));
    expect(required).not.toBeChecked();
    // The class alone keeps the warning.
    expect(screen.getByText("Obat ini memerlukan resep")).toBeInTheDocument();
  });

  it("keeps a saved \"off\" on a controlled class when the form opens", () => {
    renderForm({ ...priced, drugClass: "narcotic", requiresPrescription: false }, vi.fn(), "edit");

    expect(screen.getByLabelText("Memerlukan resep")).not.toBeChecked();
    expect(screen.getByText("Obat ini memerlukan resep")).toBeInTheDocument();
  });

  it("warns when the switch is on for a free-sale class", async () => {
    const user = userEvent.setup();
    renderForm(priced);
    await user.click(screen.getByText("Memerlukan resep"));
    expect(screen.getByText("Obat ini memerlukan resep")).toBeInTheDocument();
  });

  it("requires a drug class for Obat", async () => {
    const user = userEvent.setup();
    renderForm({ ...priced, drugClass: "" });

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Golongan obat wajib diisi untuk Obat.")).toBeInTheDocument();
    expect(screen.getByLabelText("Golongan obat")).toHaveAttribute(
      "aria-describedby",
      "product-drug-class-error",
    );
  });

  it("submits the chosen categories and the deactivated sales status", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(priced);

    await user.click(screen.getByRole("tab", { name: "Detail" }));
    await user.selectOptions(screen.getByLabelText("Kategori"), "Vitamin");
    await user.selectOptions(screen.getByLabelText("Kategori"), "Obat Bebas");
    await user.type(screen.getByLabelText("NIE (nomor izin edar)"), "NIE-001");
    await user.click(screen.getByLabelText("Dijual"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      categoryIds: ["c-vit", "c-bebas"],
      registrationNumber: "NIE-001",
      isSold: false,
    });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("category");
  });

  it("does not show deferred price features as disabled inputs", () => {
    renderForm(priced);

    expect(screen.queryByLabelText("Tingkat harga")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Harga dan katalog online")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Komisi penjualan")).not.toBeInTheDocument();
  });
});

describe("ProductForm tabs and toolbar", () => {
  const priced = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    referenceCostAmount: "300.00",
    units: [
      { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ],
  };

  it("shows one tab at a time and keeps the others mounted", async () => {
    const user = userEvent.setup();
    renderForm(priced);

    expect(screen.getByRole("tab", { name: "Satuan & harga" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Nama produk")).toBeVisible();
    expect(screen.getByLabelText("Harga jual terkecil")).toBeVisible();
    expect(screen.getByLabelText("Stok minimum (Tablet)")).not.toBeVisible();

    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    expect(screen.getByLabelText("Stok minimum (Tablet)")).toBeVisible();
    // The identity block is above the tabs, so it never scrolls out of view with a tab.
    expect(screen.getByLabelText("Nama produk")).toBeVisible();
    expect(screen.getByLabelText("Harga jual terkecil")).not.toBeVisible();
  });

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    renderForm(priced);

    screen.getByRole("tab", { name: "Satuan & harga" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Pembelian & stok" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Detail" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("shows stored quantities the Indonesian way: 5.0000 is 5, not five thousand", () => {
    renderForm({ ...priced, minStock: "5.0000", maxStock: "20.0000" });

    expect(screen.getByLabelText("Stok minimum (Tablet)")).toHaveValue("5");
    expect(screen.getByLabelText("Stok maksimal (Tablet)")).toHaveValue("20");
  });

  it("reads a typed quantity with the Indonesian marks and saves it as an API decimal", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(priced);

    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    await user.type(screen.getByLabelText("Stok minimum (Tablet)"), "20");
    await user.type(screen.getByLabelText("Stok maksimal (Tablet)"), "1.250,5");
    expect(screen.getByLabelText("Stok maksimal (Tablet)")).toHaveValue("1.250,5");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].minStock).toBe("20");
    expect(onSubmit.mock.calls[0][0].maxStock).toBe("1250.5");
  });

  it("does not mark the form changed when a stored quantity is only focused and left", async () => {
    const user = userEvent.setup();
    renderForm({ ...priced, minStock: "5.0000", maxStock: "20.0000" }, undefined, "edit");

    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    await user.click(screen.getByLabelText("Stok minimum (Tablet)"));
    await user.tab();
    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
  });

  it("says in Indonesian what is wrong when the buy period is emptied", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(priced);

    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    await user.clear(screen.getByLabelText("Periode beli (hari)"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Periode beli harus berupa angka bulat.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps Simpan in the toolbar and saves values typed in another tab", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(priced);

    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    await user.type(screen.getByLabelText("Stok minimum (Tablet)"), "10");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].minStock).toBe("10");
  });

  it("opens the first tab with an error and counts the errors on the tab", async () => {
    const user = userEvent.setup();
    renderForm({ ...priced, minStock: "20", maxStock: "5" });

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Pembelian & stok/ })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getByRole("tab", { name: /Pembelian & stok/ })).toHaveTextContent("1");
    expect(screen.getByLabelText("Stok maksimal (Tablet)")).toBeVisible();
  });

  it("says when there are unsaved changes", async () => {
    const user = userEvent.setup();
    renderForm(priced);

    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Detail" }));
    await user.type(screen.getByLabelText("Pabrik"), "PT Contoh");
    expect(screen.getByText("Belum disimpan")).toBeInTheDocument();
  });

  it("has no save button when the record is read-only", () => {
    render(
      <ProductForm
        mode="edit"
        readOnly
        taxRules={[]}
        categoryOptions={[]}
        unitOptions={UNIT_OPTIONS}
        defaultValues={{ ...defaultProductFormValues, ...priced }}
      />,
    );
    expect(screen.queryByRole("button", { name: /Simpan/ })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Satuan & harga" })).toBeInTheDocument();
  });
});

describe("ProductForm amounts", () => {
  it("formats an amount while it is typed and completes it on leaving the field", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ name: "Masker", code: "UM-MASKER", productType: "general_goods" });

    await user.selectOptions(screen.getByLabelText("Satuan terkecil"), "Pcs");
    await user.click(screen.getByLabelText("Harga jual terkecil"));
    await user.keyboard("1250000");
    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("1.250.000");
    await user.tab();
    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("1.250.000,00");

    await user.click(screen.getByLabelText("Harga pokok acuan (per Pcs)"));
    await user.keyboard("900000,5");
    await user.tab();
    expect(screen.getByLabelText("Harga pokok acuan (per Pcs)")).toHaveValue("900.000,50");

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const values = onSubmit.mock.calls[0][0];
    expect(values.units[0].sellingPriceAmount).toBe("1250000.00");
    expect(values.referenceCostAmount).toBe("900000.50");
  });

  it("shows a loaded amount in the Indonesian format and keeps HET optional", async () => {
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      referenceCostAmount: "3200.00",
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "5000.00" }],
    });

    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("5.000,00");
    expect(screen.getByLabelText("HET (per Tablet)")).toHaveValue("");
    expect(screen.getByLabelText("Harga pokok acuan (per Tablet)")).toHaveValue("3.200,00");
  });
});

describe("ProductForm margin calculator", () => {
  const base = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    referenceCostAmount: "1000.00",
    units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "0.00" }],
  };

  it("sets the selling price from a typed margin and shows the markup", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(base);
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    await user.click(screen.getByLabelText("% Margin terkecil"));
    await user.keyboard("25");

    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("1.333,33");
    expect(screen.getByLabelText("% Markup terkecil")).toHaveValue("33,33");
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("25");

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].units[0].sellingPriceAmount).toBe("1333.33");
  });

  it("sets the selling price from a typed markup", async () => {
    const user = userEvent.setup();
    renderForm(base);
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    await user.click(screen.getByLabelText("% Markup terkecil"));
    await user.keyboard("50");

    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("1.500,00");
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("33,33");
  });

  it("updates margin and markup when the selling price is typed", async () => {
    const user = userEvent.setup();
    renderForm(base);
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    await user.click(screen.getByLabelText("Harga jual terkecil"));
    await user.keyboard("1500");
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("33,33");
    expect(screen.getByLabelText("% Markup terkecil")).toHaveValue("50");
  });

  it("follows a change of the reference cost", async () => {
    const user = userEvent.setup();
    renderForm({ ...base, units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "1500.00" }] });
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    expect(screen.getByLabelText("% Markup terkecil")).toHaveValue("50");
    await user.click(screen.getByLabelText("Harga pokok acuan (per Tablet)"));
    await user.keyboard("750");
    expect(screen.getByLabelText("% Markup terkecil")).toHaveValue("100");
  });

  it("asks for the reference cost first when it is zero", async () => {
    const user = userEvent.setup();
    renderForm({ ...base, referenceCostAmount: "0.00" });
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    expect(screen.getByLabelText("% Margin terkecil")).toBeDisabled();
    expect(screen.getByLabelText("% Markup terkecil")).toBeDisabled();
    expect(screen.getByText(/Isi harga pokok acuan lebih dulu/)).toBeInTheDocument();
  });

  it("uses the unit's own cost for a tiered unit", async () => {
    const user = userEvent.setup();
    renderForm({
      ...base,
      units: [
        { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "1250.00" },
        { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "0.00" },
      ],
    });
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));

    await user.click(screen.getByLabelText("% Markup tingkat 2"));
    await user.keyboard("25");
    // cost of a Strip is 1000 x 10, so a 25 % markup is 12.500
    expect(screen.getByLabelText("Harga jual tingkat 2")).toHaveValue("12.500,00");
  });
});

describe("ProductForm design details", () => {
  const filled = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
  };

  it("has three tabs, with the purchase rules in their own tab", async () => {
    const user = userEvent.setup();
    renderForm(filled);

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Satuan & harga",
      "Pembelian & stok",
      "Detail",
    ]);
    expect(screen.getByLabelText("Harga pokok acuan (per Tablet)")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    expect(screen.getByText("Aturan pembelian")).toBeVisible();
    expect(screen.getByLabelText("Harga pokok acuan (per Tablet)")).not.toBeVisible();
  });

  it("shows the selling price beside its unit on the first tab", () => {
    renderForm(filled);
    expect(screen.getByLabelText("Satuan terkecil")).toBeVisible();
    expect(screen.getByLabelText("Harga jual terkecil")).toBeVisible();
  });

  it("says what a factor means, and removes a unit with an icon button named after it", async () => {
    const user = userEvent.setup();
    renderForm({
      ...filled,
      units: [
        { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
      ],
    });

    expect(screen.getByText("1 Strip = 10 Tablet")).toBeInTheDocument();
    expect(screen.getByText("Satuan terkecil: menyimpan stok dan harga pokok.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hapus satuan terkecil" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hapus satuan tingkat 2" }));
    expect(screen.queryByLabelText("Satuan tingkat 2")).not.toBeInTheDocument();
  });

  it("marks the required fields, and Golongan obat only for a drug", async () => {
    const user = userEvent.setup();
    renderForm(filled);

    const star = (text: string) => screen.getByText(text, { selector: "label" }).className;
    expect(star("Nama produk")).toContain("after:content-['*']");
    expect(star("SKU")).toContain("after:content-['*']");
    expect(star("Golongan obat")).toContain("after:content-['*']");

    await user.click(screen.getByRole("radio", { name: "Barang umum" }));
    expect(star("Golongan obat")).not.toContain("after:content-['*']");
  });

  it("shows the yes/no settings as switches with a line of explanation", async () => {
    const user = userEvent.setup();
    renderForm(filled);
    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));

    const batch = screen.getByRole("switch", { name: "Lacak per batch" });
    expect(batch).not.toBeChecked();
    await user.click(batch);
    expect(batch).toBeChecked();
    expect(batch).toHaveAccessibleDescription("Nomor batch dan kedaluwarsa wajib diisi saat penerimaan.");

    expect(screen.getByRole("switch", { name: "Dijual" })).toBeChecked();
    await user.click(screen.getByRole("tab", { name: "Detail" }));
    expect(screen.getByRole("switch", { name: "Memerlukan resep" })).toBeInTheDocument();
  });

  it("is marked as view mode when it is read-only (the look itself is CSS)", () => {
    const { container } = render(
      <ProductForm
        mode="edit"
        readOnly
        taxRules={[]}
        categoryOptions={[]}
        unitOptions={UNIT_OPTIONS}
        defaultValues={{ ...defaultProductFormValues, ...filled }}
      />,
    );
    expect(container.querySelector("form")).toHaveClass("view-mode");
  });

  it("asks the browser to confirm closing the tab only while there are unsaved changes", async () => {
    const user = userEvent.setup();
    renderForm(filled);

    const closing = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    await user.click(screen.getByRole("tab", { name: "Detail" }));
    await user.type(screen.getByLabelText("Pabrik"), "PT Contoh");
    expect(closing()).toBe(true);
  });
});

describe("ProductForm regrouped layout", () => {
  it("fills a complete minimal product without switching tabs", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      units: [{ unitId: "", conversionFactor: 1, sellingPriceAmount: "0.00" }],
    });

    await user.selectOptions(screen.getByLabelText("Golongan obat"), "otc");
    await user.selectOptions(screen.getByLabelText("Satuan terkecil"), "Tablet");
    await user.clear(screen.getByLabelText("Harga jual terkecil"));
    await user.type(screen.getByLabelText("Harga jual terkecil"), "500");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      drugClass: "otc",
      units: [{ unitId: unit("Tablet"), sellingPriceAmount: "500.00" }],
    });
  });

  it("keeps the identity and the selling status on screen whatever tab is open", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    for (const name of ["Satuan & harga", "Pembelian & stok", "Detail"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(screen.getByLabelText("Nama produk")).toBeVisible();
      expect(screen.getByLabelText("SKU")).toBeVisible();
      expect(screen.getByLabelText("Golongan obat")).toBeVisible();
      expect(screen.getByLabelText("Kategori")).toBeVisible();
      expect(screen.getByRole("switch", { name: "Dijual" })).toBeVisible();
    }
  });

  it("hides the margin columns until Lihat margin is switched on", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      referenceCostAmount: "300.00",
      units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    expect(screen.queryByRole("columnheader", { name: "Harga pokok" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("% Margin terkecil")).not.toBeInTheDocument();
    // The price itself is on the row from the start.
    expect(screen.getByLabelText("Harga jual terkecil")).toHaveValue("500,00");
    await user.click(screen.getByRole("switch", { name: "Lihat margin" }));
    expect(screen.getByRole("columnheader", { name: "Harga pokok" })).toBeVisible();
    expect(screen.getByLabelText("% Margin terkecil")).toHaveValue("40");
  });
});

describe("ProductForm review fixes", () => {
  it("survives a fractional factor and says the factor must be whole", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      units: [
        { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
      ],
    });

    const factor = screen.getByLabelText("Faktor konversi tingkat 2");
    await user.clear(factor);
    await user.type(factor, "2.5");
    // The form is still on screen (before the fix this threw a RangeError and blanked it).
    expect(screen.getByLabelText("Nama produk")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Faktor konversi harus bilangan bulat.")).toBeInTheDocument();
  });
});

describe("ProductForm categories and units (the two masters)", () => {
  const filled = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    units: [{ unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" }],
  };

  it("offers only active categories, adds chips in the order chosen, and stops at three", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(filled);

    const select = screen.getByLabelText("Kategori");
    // The inactive category is never offered.
    expect(Array.from(select.querySelectorAll("option")).map((option) => option.textContent)).toEqual([
      "Pilih kategori…",
      "Flu & Batuk",
      "Obat Bebas",
      "Vitamin",
      "Herbal",
    ]);

    await user.selectOptions(select, "Vitamin");
    await user.selectOptions(select, "Herbal");
    // user-event matches an option by value or innerHTML ("Flu &amp; Batuk"), so a name with & is picked by value.
    await user.selectOptions(select, "c-flu");
    expect(screen.getByLabelText("Kategori")).toBeDisabled();
    expect(screen.getByText("Pilih paling banyak 3 kategori.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].categoryIds).toEqual(["c-vit", "c-herbal", "c-flu"]);
  });

  it("removes a chip by keyboard and frees the select again", async () => {
    const user = userEvent.setup();
    renderForm({ ...filled, categoryIds: ["c-flu", "c-bebas", "c-vit"] });
    expect(screen.getByLabelText("Kategori")).toBeDisabled();

    screen.getByRole("button", { name: "Hapus kategori Obat Bebas" }).focus();
    await user.keyboard("{Enter}");

    expect(screen.queryByRole("button", { name: "Hapus kategori Obat Bebas" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Kategori")).toBeEnabled();
  });

  it("keeps an inactive category the product already has, marked nonaktif, but never offers it again", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ ...filled, categoryIds: ["c-lama"] });

    const chips = screen.getByRole("list", { name: "kategori terpilih" });
    expect(chips).toHaveTextContent("Kategori Lama");
    expect(chips).toHaveTextContent("nonaktif");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].categoryIds).toEqual(["c-lama"]);

    // Once removed it cannot come back.
    await user.click(screen.getByRole("button", { name: "Hapus kategori Kategori Lama" }));
    expect(screen.queryByRole("option", { name: "Kategori Lama" })).not.toBeInTheDocument();
  });

  it("keeps an inactive unit the product already has in that row, and no other row can pick it", async () => {
    const user = userEvent.setup();
    renderForm(
      {
        ...filled,
        units: [
          { unitId: "u-lama", conversionFactor: 1, sellingPriceAmount: "500.00" },
          { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
        ],
      },
      undefined,
      "edit",
      { unitOptions: [...UNIT_OPTIONS, { id: "u-lama", name: "Satuan Lama", isActive: false }] },
    );

    const smallest = screen.getByLabelText("Satuan terkecil");
    expect(smallest).toHaveDisplayValue("Satuan Lama");
    const secondOptions = Array.from(screen.getByLabelText("Satuan tingkat 2").querySelectorAll("option")).map(
      (option) => option.textContent,
    );
    expect(secondOptions).not.toContain("Satuan Lama");
    // The rest of the form still reads the name, for the hint and the stock labels.
    expect(screen.getByText("1 Strip = 10 Satuan Lama")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Pembelian & stok" }));
    expect(screen.getByLabelText("Stok minimum (Satuan Lama)")).toBeInTheDocument();
  });

  describe("quick-add", () => {
    it("shows no + without the write permission of the master", async () => {
      renderForm(filled);
  
      expect(screen.queryByRole("button", { name: "Tambah kategori baru" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Tambah satuan baru" })).not.toBeInTheDocument();
    });

    it("adds a category in the dialog, selects it, and does NOT save the product", async () => {
      const user = userEvent.setup();
      const addCategory = vi.fn().mockResolvedValue({ id: "c-baru", name: "Suplemen", isActive: true });
      const onSubmit = renderForm(filled, undefined, "create", { quickAdd: { category: addCategory } });
  
      await user.click(screen.getByRole("button", { name: "Tambah kategori baru" }));
      const dialog = screen.getByRole("dialog", { name: "Kategori produk baru" });
      await user.type(within(dialog).getByRole("textbox", { name: /Nama/ }), "Suplemen");
      await user.click(within(dialog).getByRole("button", { name: "Simpan" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(addCategory).toHaveBeenCalledWith({ name: "Suplemen", isActive: true });
      expect(screen.getByRole("list", { name: "kategori terpilih" })).toHaveTextContent("Suplemen");
      // The dialog has a form of its own; its submit must never reach the product form.
      expect(onSubmit).not.toHaveBeenCalled();

      // The new category is part of what the product saves.
      await user.click(screen.getByRole("button", { name: "Simpan" }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0].categoryIds).toEqual(["c-baru"]);
    });

    it("shows a taken category name in the dialog and keeps the product untouched", async () => {
      const user = userEvent.setup();
      const addCategory = vi.fn().mockRejectedValue(new ApiError("PRODUCT_CATEGORY_NAME_TAKEN", 409));
      const onSubmit = renderForm(filled, undefined, "create", { quickAdd: { category: addCategory } });
  
      await user.click(screen.getByRole("button", { name: "Tambah kategori baru" }));
      const dialog = screen.getByRole("dialog");
      await user.type(within(dialog).getByRole("textbox", { name: /Nama/ }), "Vitamin");
      await user.click(within(dialog).getByRole("button", { name: "Simpan" }));

      expect(await within(dialog).findByText(messageForCode("PRODUCT_CATEGORY_NAME_TAKEN"))).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "kategori terpilih" })).not.toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("disables the category + at the limit of three", async () => {
      renderForm(
        { ...filled, categoryIds: ["c-flu", "c-bebas", "c-vit"] },
        undefined,
        "create",
        { quickAdd: { category: vi.fn() } },
      );
        expect(screen.getByRole("button", { name: "Tambah kategori baru" })).toBeDisabled();
    });

    it("adds a unit for one row and selects it in that row only", async () => {
      const user = userEvent.setup();
      const addUnit = vi.fn().mockResolvedValue({ id: "u-botol", name: "Botol", isActive: true });
      renderForm(
        {
          ...filled,
          units: [
            { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
            { unitId: "", conversionFactor: 10, sellingPriceAmount: "0.00" },
          ],
        },
        undefined,
        "create",
        { quickAdd: { unit: addUnit } },
      );

      // Each row has its own +; the second asks for a unit.
      const pluses = screen.getAllByRole("button", { name: "Tambah satuan baru" });
      expect(pluses).toHaveLength(2);
      await user.click(pluses[1]);
      const dialog = screen.getByRole("dialog", { name: "Satuan baru" });
      await user.type(within(dialog).getByRole("textbox", { name: /Nama/ }), "Botol");
      await user.click(within(dialog).getByRole("button", { name: "Simpan" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(addUnit).toHaveBeenCalledWith({ name: "Botol", isActive: true });
      expect(screen.getByLabelText("Satuan tingkat 2")).toHaveDisplayValue("Botol");
      expect(screen.getByLabelText("Satuan terkecil")).toHaveDisplayValue("Tablet");
      expect(screen.getByText("1 Botol = 10 Tablet")).toBeInTheDocument();
    });

    it("has no unit + on the locked smallest unit, and none on a read-only record", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn().mockRejectedValue(new ApiError("SMALLEST_UNIT_LOCKED", 409));
      renderForm({ ...filled }, onSubmit, "edit", { quickAdd: { unit: vi.fn() } });
      expect(screen.getAllByRole("button", { name: "Tambah satuan baru" })).toHaveLength(1);

      await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));
      await screen.findByText(messageForCode("SMALLEST_UNIT_LOCKED"));
      expect(screen.queryByRole("button", { name: "Tambah satuan baru" })).not.toBeInTheDocument();
    });
  });

  describe("an empty master", () => {
    it("says how to create the first category, with a link that opens in a new tab, only when the user may write", async () => {
      const { unmount } = render(
        <MemoryRouter>
          <ProductForm
            mode="create"
            taxRules={TAX_RULES}
            categoryOptions={[{ id: "c-lama", name: "Lama", isActive: false }]}
            unitOptions={UNIT_OPTIONS}
            quickAdd={{ category: vi.fn() }}
            defaultValues={{ ...defaultProductFormValues, ...filled }}
          />
        </MemoryRouter>,
      );
      const link = screen.getByRole("link", { name: "Buat kategori pertama" });
      expect(link).toHaveAttribute("href", "/masterdata/product-categories");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
      unmount();

      render(
        <MemoryRouter>
          <ProductForm
            mode="create"
            taxRules={TAX_RULES}
            categoryOptions={[]}
            unitOptions={UNIT_OPTIONS}
            defaultValues={{ ...defaultProductFormValues, ...filled }}
          />
        </MemoryRouter>,
      );
      expect(screen.queryByRole("link", { name: "Buat kategori pertama" })).not.toBeInTheDocument();
      expect(screen.getByText("Pilih paling banyak 3 kategori.")).toBeInTheDocument();
    });

    it("says how to create the first unit when no unit is active, only when the user may write", () => {
      render(
        <MemoryRouter>
          <ProductForm
            mode="create"
            taxRules={TAX_RULES}
            categoryOptions={CATEGORY_OPTIONS}
            unitOptions={[]}
            quickAdd={{ unit: vi.fn() }}
            defaultValues={{
              ...defaultProductFormValues,
              ...filled,
              units: [{ unitId: "", conversionFactor: 1, sellingPriceAmount: "0.00" }],
            }}
          />
        </MemoryRouter>,
      );
      const link = screen.getByRole("link", { name: "Buat satuan pertama" });
      expect(link).toHaveAttribute("href", "/masterdata/units");
      expect(link).toHaveAttribute("target", "_blank");
    });
  });

  describe("server errors", () => {
    const submitWith = async (error: ApiError, overrides: Partial<ProductFormValues> = filled) => {
      const user = userEvent.setup();
      renderForm(overrides, vi.fn().mockRejectedValue(error));
      await user.click(screen.getByRole("button", { name: "Simpan" }));
    };

    it("places a unit used twice next to the row the API names by unitId", async () => {
      await submitWith(new ApiError("UNIT_NAME_DUPLICATE", 422, { unitId: unit("Strip") }), {
        ...filled,
        units: [
          { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
          { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
        ],
      });

      expect(await screen.findByText(messageForCode("UNIT_NAME_DUPLICATE"))).toBeInTheDocument();
      expect(screen.getByLabelText("Satuan tingkat 2")).toBeInvalid();
      expect(screen.getByLabelText("Satuan terkecil")).toBeValid();
    });

    it.each(["UNIT_NOT_FOUND", "UNIT_INACTIVE"])("places %s on the unit row", async (code) => {
      await submitWith(new ApiError(code, 422, { unitId: unit("Tablet") }));
      expect(await screen.findByText(messageForCode(code))).toBeInTheDocument();
      expect(screen.getByLabelText("Satuan terkecil")).toBeInvalid();
    });

    it("places UNIT_FACTOR_INVALID and PRICE_EXCEEDS_HET by unitId on the factor and the price", async () => {
      const two = {
        ...filled,
        units: [
          { unitId: unit("Tablet"), conversionFactor: 1, sellingPriceAmount: "500.00" },
          { unitId: unit("Strip"), conversionFactor: 10, sellingPriceAmount: "5000.00" },
        ],
      };
      await submitWith(new ApiError("UNIT_FACTOR_INVALID", 422, { unitId: unit("Strip") }), two);
      expect(await screen.findByText(messageForCode("UNIT_FACTOR_INVALID"))).toBeInTheDocument();
      expect(screen.getByLabelText("Faktor konversi tingkat 2")).toBeInvalid();
    });

    it.each(["PRODUCT_CATEGORY_LIMIT_EXCEEDED", "PRODUCT_CATEGORY_NOT_FOUND", "PRODUCT_CATEGORY_INACTIVE"])(
      "places %s under the always-visible categories",
      async (code) => {
        await submitWith(new ApiError(code, 422), { ...filled, categoryIds: ["c-flu"] });

        expect(await screen.findByText(messageForCode(code))).toBeInTheDocument();
        expect(screen.getByLabelText("Kategori")).toBeVisible();
        expect(screen.getByLabelText("Kategori")).toBeInvalid();
      },
    );
  });
});
