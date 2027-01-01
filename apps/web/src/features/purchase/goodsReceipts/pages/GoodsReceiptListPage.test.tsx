import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { GoodsReceiptListPage } from "./GoodsReceiptListPage";

const useGoodsReceiptList = vi.hoisted(() => vi.fn());
const useContactList = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() => vi.fn<(permission: string) => boolean>());

vi.mock("../hooks/useGoodsReceipts", () => ({ useGoodsReceiptList }));

vi.mock("@/features/masterdata/contacts/hooks/useContacts", () => ({ useContactList }));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));

vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));

vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const receipt = {
  id: "01a230ac-0000-7000-8000-0000000000b1",
  documentNumber: "PB/2027/01/00001",
  status: "posted",
  receiptDate: "2027-01-01",
  supplier: { id: "s1", name: "PBF Contoh" },
  supplierReference: "SJ-001",
  totalAmount: "210000.00",
  createdAt: "2026-12-31T18:00:00Z",
  createdBy: { id: "u1", displayName: "Administrator" },
};

function page(items: unknown[]) {
  return {
    isLoading: false,
    isError: false,
    data: { pages: [{ items }] },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <GoodsReceiptListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  useGoodsReceiptList.mockReturnValue(page([receipt]));
  useContactList.mockReturnValue(page([{ id: "s1", name: "PBF Contoh", isActive: true }]));
});

describe("GoodsReceiptListPage", () => {
  it("shows a receipt with its date and total, and a link to it", () => {
    renderPage();

    expect(screen.getByText("1 Jan 2027")).toBeInTheDocument();
    expect(screen.getByText("Rp 210.000,00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lihat PB/2027/01/00001" })).toHaveAttribute(
      "href",
      `/purchase/goods-receipts/${receipt.id}`,
    );
  });

  it("sends the chosen supplier to the server and shows it as a chip", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Pemasok"), "s1");

    expect(useGoodsReceiptList).toHaveBeenLastCalledWith({ search: "", supplierId: "s1" });
    expect(screen.getByText("Pemasok: PBF Contoh")).toBeInTheDocument();
  });

  it("offers no supplier filter without ms.contact.read", () => {
    hasPermission.mockImplementation((permission) => permission === "purchase.receipt.read");
    renderPage();

    expect(screen.queryByRole("button", { name: "Filter" })).not.toBeInTheDocument();
    expect(useContactList).not.toHaveBeenCalled();
  });

  it("exports the loaded rows", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    const [filename, , rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("penerimaan-barang.csv");
    expect(rows[0]).toEqual([
      "PB/2027/01/00001",
      "2027-01-01",
      "PBF Contoh",
      "SJ-001",
      "210000.00",
      "Diposting",
      "",
      "Administrator",
    ]);
  });

  it("shows a cancelled receipt with its reason", () => {
    useGoodsReceiptList.mockReturnValue(
      page([{ ...receipt, status: "cancelled", cancelReason: "Salah pemasok" }]),
    );
    renderPage();

    expect(screen.getByText("Dibatalkan")).toBeInTheDocument();
    expect(screen.getByText("Salah pemasok")).toBeInTheDocument();
  });

  it("says when there are no receipts yet", () => {
    useGoodsReceiptList.mockReturnValue(page([]));
    renderPage();

    expect(screen.getByText("Belum ada penerimaan barang.")).toBeInTheDocument();
  });
});
