import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { TaxRuleListPage } from "./TaxRuleListPage";

const useTaxRuleList = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() =>
  vi.fn((permission: string) => permission === "masterdata.tax.read"),
);

vi.mock("../hooks/useTaxRules", () => ({ useTaxRuleList }));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));

vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));

const rules = [
  {
    id: "01a230ac-0000-7000-8000-0000000000a1",
    name: "PPN 11%",
    ratePercent: "11.00",
    isActive: true,
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-01T09:00:00Z",
    createdBy: { id: "u1", displayName: "Administrator" },
    updatedBy: { id: "u1", displayName: "Administrator" },
  },
  {
    id: "01a230ac-0000-7000-8000-0000000000a2",
    name: "PPN 0%",
    ratePercent: "0.00",
    isActive: false,
    createdAt: "2026-12-02T09:00:00Z",
    updatedAt: "2026-12-02T09:00:00Z",
  },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <TaxRuleListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  useTaxRuleList.mockReturnValue({ isLoading: false, isError: false, data: { items: rules } });
});

describe("TaxRuleListPage", () => {
  it("explains how to create the first rule when no rule is seeded", () => {
    useTaxRuleList.mockReturnValue({ isLoading: false, isError: false, data: { items: [] } });
    renderPage();

    expect(screen.getByText(/Belum ada aturan pajak/)).toBeInTheDocument();
    // The header action and the empty state both lead to the form.
    expect(screen.getAllByRole("link", { name: "Aturan pajak baru" })).toHaveLength(2);
  });

  it("filters loaded rows by name and status in the browser", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText("PPN 11%")).toBeInTheDocument();
    expect(screen.getByText("PPN 0%")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Cari aturan pajak"), "11");
    expect(screen.getByText("PPN 11%")).toBeInTheDocument();
    expect(screen.queryByText("PPN 0%")).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText("Cari aturan pajak"));
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "inactive");
    await user.click(screen.getByRole("button", { name: "Selesai" }));
    expect(screen.getByText("PPN 0%")).toBeInTheDocument();
    expect(screen.queryByText("PPN 11%")).not.toBeInTheDocument();
  });

  it("exports the loaded rows and formats the rate as an id-ID decimal string", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    expect(downloadCsv).toHaveBeenCalledTimes(1);
    const [filename, header, rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("aturan-pajak.csv");
    expect(header).toEqual(["Nama", "Tarif", "Status", "Dibuat oleh", "Diubah oleh"]);
    expect(rows[0]).toEqual(["PPN 11%", "11%", "Aktif", "Administrator", "Administrator"]);
    expect(rows[1]).toEqual(["PPN 0%", "0%", "Nonaktif", "Sistem", "Sistem"]);
  });

  it("hides the write action from a user without masterdata.tax.write", () => {
    hasPermission.mockImplementation((permission: string) => permission === "masterdata.tax.read");
    renderPage();

    expect(screen.queryByText("Aturan pajak baru")).not.toBeInTheDocument();
    expect(screen.queryByText("Ubah")).not.toBeInTheDocument();
  });
});
