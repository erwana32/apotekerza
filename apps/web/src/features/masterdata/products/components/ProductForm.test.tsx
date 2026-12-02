import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import { defaultProductFormValues, type ProductFormValues } from "../schemas/productFormSchema";

import { ProductForm } from "./ProductForm";

const searchProductCodes = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useProducts", () => ({ searchProductCodes }));

function renderForm(
  overrides: Partial<ProductFormValues> = {},
  onSubmit = vi.fn().mockResolvedValue(undefined),
  mode: "create" | "edit" = "create",
) {
  render(
    <ProductForm
      mode={mode}
      taxRules={[{ id: "t1", name: "PPN 11%", ratePercent: "11.00", isActive: true, createdAt: "", updatedAt: "" }]}
      defaultValues={{ ...defaultProductFormValues, ...overrides }}
      onSubmit={onSubmit}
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
        units: [{ unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" }],
      },
      onSubmit,
    );

    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("SKU sudah dipakai produk lain.")).toBeInTheDocument();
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
      units: [{ unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    await user.click(screen.getByRole("button", { name: "Tambah satuan" }));
    await user.type(screen.getByLabelText("Nama satuan tingkat 2"), "Strip");
    await user.clear(screen.getByLabelText("Faktor konversi tingkat 2"));
    await user.type(screen.getByLabelText("Faktor konversi tingkat 2"), "10");
    await user.clear(screen.getByLabelText("Harga jual tingkat 2"));
    await user.type(screen.getByLabelText("Harga jual tingkat 2"), "5000.00");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].units).toEqual([
      { unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ]);
  });

  it("shows a duplicate unit name next to the second unit", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      units: [{ unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" }],
    });

    await user.click(screen.getByRole("button", { name: "Tambah satuan" }));
    await user.type(screen.getByLabelText("Nama satuan tingkat 2"), "tablet");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama satuan sudah dipakai satuan lain.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nama satuan tingkat 2")).toHaveAttribute(
      "aria-describedby",
      "unit-name-error-1",
    );
  });

  it("requires exactly one smallest unit and unique factors", async () => {
    const user = userEvent.setup();
    renderForm({
      code: "OB-PAR500MG",
      name: "Paracetamol 500 mg",
      drugClass: "otc",
      units: [{ unitName: "Strip", conversionFactor: 2, sellingPriceAmount: "5000.00" }],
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
        { unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
        { unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "7000.00" },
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
        units: [{ unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" }],
      },
      onSubmit,
      "edit",
    );

    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    expect(await screen.findByText(messageForCode("SMALLEST_UNIT_LOCKED"))).toBeInTheDocument();
    expect(screen.getByLabelText("Nama satuan terkecil")).toBeDisabled();
  });
});

describe("ProductForm prices and purchase rules", () => {
  const priced = {
    code: "OB-PAR500MG",
    name: "Paracetamol 500 mg",
    drugClass: "otc" as const,
    referenceCostAmount: "300.00",
    units: [
      { unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "500.00" },
      { unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5000.00" },
    ],
  };

  it("shows a BigInt margin preview per unit, labelled as not stored", () => {
    renderForm(priced);

    expect(screen.getByText("Pratinjau, tidak disimpan")).toBeInTheDocument();
    expect(screen.getByText("Rp 200,00 (40,0%)")).toBeInTheDocument();
    expect(screen.getByText("Rp 2.000,00 (40,0%)")).toBeInTheDocument();
  });

  it("shows a dash when a unit's selling price is zero", () => {
    renderForm({
      ...priced,
      units: [{ unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "0.00" }],
    });

    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
  });

  it("hides and clears HET for Barang umum", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ ...priced, productType: "general_goods", hetAmount: "600.00" });

    expect(screen.queryByLabelText(/HET/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].hetAmount).toBe("");
  });

  it("shows the smallest unit name next to min/max and rejects max below min", async () => {
    const user = userEvent.setup();
    renderForm({ ...priced, minStock: "20", maxStock: "10" });

    expect(screen.getByLabelText("Stok minimum (Tablet)")).toBeInTheDocument();
    expect(screen.getByText(/0 berarti 30 hari\. Defecta belum memakai periode ini/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(
      await screen.findByText("Stok maksimal tidak boleh lebih kecil dari stok minimal."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Stok maksimal (Tablet)")).toHaveAttribute(
      "aria-describedby",
      "product-max-stock-error",
    );
  });

  it("forces Wajib resep on and disables it for a controlled drug class", async () => {
    const user = userEvent.setup();
    renderForm(priced);

    await user.selectOptions(screen.getByLabelText("Golongan obat"), "narcotic");

    const required = screen.getByLabelText("Memerlukan resep");
    expect(required).toBeChecked();
    expect(required).toBeDisabled();
    expect(screen.getByText(/Golongan obat ini mewajibkan resep/)).toBeInTheDocument();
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

  it("submits free-text category and the deactivated sales status", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm(priced);

    await user.type(screen.getByLabelText("Kategori"), "Suplemen");
    await user.type(screen.getByLabelText("NIE (nomor izin edar)"), "NIE-001");
    await user.click(screen.getByLabelText("Dijual"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      category: "Suplemen",
      registrationNumber: "NIE-001",
      isSold: false,
    });
  });

  it("shows deferred price features as disabled with a note", () => {
    renderForm(priced);

    expect(screen.getByLabelText("Tingkat harga")).toBeDisabled();
    expect(screen.getByLabelText("Harga dan katalog online")).toBeDisabled();
    expect(screen.getByLabelText("Komisi penjualan")).toBeDisabled();
    expect(screen.getByText(/Ditunda: harga per jumlah/)).toBeInTheDocument();
  });
});
