import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { GoodsReceiptDetailPage } from "./GoodsReceiptDetailPage";

const useGoodsReceipt = vi.hoisted(() => vi.fn());
const mutateAsync = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() => vi.fn<(permission: string) => boolean>());

vi.mock("../hooks/useGoodsReceipts", () => ({
  useGoodsReceipt,
  useCancelGoodsReceipt: () => ({ mutateAsync }),
}));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));

const receipt = {
  id: "r1",
  documentNumber: "PB/2027/01/00001",
  status: "posted",
  receiptDate: "2027-01-01",
  invoiceDate: "2027-01-01",
  supplier: { id: "s1", name: "PBF Contoh" },
  paymentMethod: "credit",
  taxMode: "none",
  subtotalAmount: "210000.00",
  invoiceDiscountAmount: "0.00",
  discountAmount: "0.00",
  taxAmount: "0.00",
  otherCostAmount: "0.00",
  cashbackAmount: "0.00",
  totalAmount: "210000.00",
  createdAt: "2027-01-01T03:00:00Z",
  lines: [],
};

function show(data: object, state?: object) {
  useGoodsReceipt.mockReturnValue({ isError: false, data });
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/r1", state }]}>
      <Routes>
        <Route path="/:goodsReceiptId" element={<GoodsReceiptDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const openDialog = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Batalkan penerimaan" }));
  return { user, dialog: within(screen.getByRole("dialog")) };
};

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  mutateAsync.mockResolvedValue({});
});

describe("GoodsReceiptDetailPage", () => {
  it("cancels with the reason after a confirmation, and says so", async () => {
    show(receipt);
    const { user, dialog } = await openDialog();
    expect(dialog.queryByText(/dibayar tunai/)).not.toBeInTheDocument();

    await user.type(dialog.getByLabelText("Alasan pembatalan"), "  Salah pemasok ");
    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(mutateAsync).toHaveBeenCalledWith("Salah pemasok");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Penerimaan PB/2027/01/00001 dibatalkan.")).toBeInTheDocument();
  });

  it("asks for a reason first", async () => {
    show(receipt);
    const { user, dialog } = await openDialog();

    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(dialog.getByText("Alasan pembatalan wajib diisi.")).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("warns about Kas for a cash receipt and keeps the dialog on a refusal", async () => {
    mutateAsync.mockRejectedValue(new ApiError("STOCK_ALREADY_USED", 409));
    show({ ...receipt, paymentMethod: "cash" });
    const { user, dialog } = await openDialog();
    expect(dialog.getByText(/dibayar tunai/)).toBeInTheDocument();

    await user.type(dialog.getByLabelText("Alasan pembatalan"), "Salah");
    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(dialog.getByText(/sudah dipakai/)).toBeInTheDocument();
  });

  it("names the product whose stock was used", async () => {
    mutateAsync.mockRejectedValue(new ApiError("STOCK_ALREADY_USED", 409, { productId: "p1" }));
    show({
      ...receipt,
      lines: [
        {
          lineNo: 1,
          productId: "p1",
          productName: "Obat Uji",
          quantity: "1",
          conversionFactor: 1,
          discountAmount: "0.00",
          taxAmount: "0.00",
          totalAmount: "0.00",
        },
      ],
    });
    const { user, dialog } = await openDialog();

    await user.type(dialog.getByLabelText("Alasan pembatalan"), "Salah");
    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(dialog.getByText(/Stok Obat Uji dari penerimaan ini sudah dipakai/)).toBeInTheDocument();
  });

  it("closes the dialog when someone else cancelled first", async () => {
    mutateAsync.mockRejectedValue(new ApiError("GOODS_RECEIPT_ALREADY_CANCELLED", 409));
    show(receipt);
    const { user, dialog } = await openDialog();

    await user.type(dialog.getByLabelText("Alasan pembatalan"), "Salah");
    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Penerimaan PB/2027/01/00001 sudah dibatalkan sebelumnya.")).toBeInTheDocument();
  });

  it("replaces the notice of the save with that of the cancellation", async () => {
    show(receipt, { notice: "Penerimaan PB/2027/01/00001 disimpan." });
    expect(screen.getByText(/disimpan/)).toBeInTheDocument();
    const { user, dialog } = await openDialog();

    await user.type(dialog.getByLabelText("Alasan pembatalan"), "Salah");
    await user.click(dialog.getByRole("button", { name: "Batalkan penerimaan" }));

    expect(screen.queryByText(/disimpan/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tutup" }));
    expect(screen.queryByText(/disimpan|dibatalkan\./)).not.toBeInTheDocument();
  });

  it("shows who cancelled and why, and offers no second cancellation", () => {
    show({
      ...receipt,
      status: "cancelled",
      cancelReason: "Salah pemasok",
      cancelledAt: "2027-01-01T04:00:00Z",
      cancelledBy: { id: "u1", displayName: "Administrator" },
    });

    expect(screen.getByText("Dibatalkan")).toBeInTheDocument();
    expect(screen.getByText("Salah pemasok")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Batalkan penerimaan" })).not.toBeInTheDocument();
  });

  it("offers no cancellation without the permission", () => {
    hasPermission.mockReturnValue(false);
    show(receipt);

    expect(screen.queryByRole("button", { name: "Batalkan penerimaan" })).not.toBeInTheDocument();
  });
});
