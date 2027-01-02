import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { SaleDetailPage } from "./SaleDetailPage";
import { SaleListPage } from "./SaleListPage";

const useSaleList = vi.hoisted(() => vi.fn());
const useSale = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useSales", () => ({ useSaleList, useSale }));
vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission: () => true }) }));
vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const sale = {
  id: "s1",
  documentNumber: "PJ/2027/01/00001",
  status: "posted",
  saleDate: "2027-01-02",
  createdAt: "2027-01-02T03:00:00Z",
  createdBy: { id: "u1", displayName: "Petugas Uji" },
  totalAmount: "14100.00",
};

beforeEach(() => {
  vi.clearAllMocks();
  useSaleList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: [sale] }] },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
});

describe("SaleListPage", () => {
  it("lists a sale with a link to it, searches, and exports", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SaleListPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Rp 14.100,00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lihat PJ/2027/01/00001" })).toHaveAttribute("href", "/pos/sales/s1");

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));
    const [filename, , rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("penjualan.csv");
    expect(rows[0][0]).toBe("PJ/2027/01/00001");

    await user.type(screen.getByRole("textbox", { name: "Cari penjualan" }), "0001");
    expect(useSaleList).toHaveBeenLastCalledWith("0001");
  });
});

describe("SaleDetailPage", () => {
  it("shows the lines, the money received, and the change", () => {
    useSale.mockReturnValue({
      isError: false,
      data: {
        ...sale,
        tenderedAmount: "20000.00",
        changeAmount: "5900.00",
        lines: [
          {
            lineNo: 1,
            productName: "Obat Uji",
            productCode: "OBT-1",
            quantity: "2.0000",
            unitName: "Strip",
            unitPrice: "5550.00",
            totalAmount: "11100.00",
          },
        ],
      },
    });
    render(
      <MemoryRouter initialEntries={["/s1"]}>
        <Routes>
          <Route path="/:saleId" element={<SaleDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Obat Uji")).toBeInTheDocument();
    expect(screen.getByText("2 Strip")).toBeInTheDocument();
    expect(screen.getByText("Rp 20.000,00")).toBeInTheDocument();
    expect(screen.getByText("Rp 5.900,00")).toBeInTheDocument();
  });
});
