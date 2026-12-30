import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GeneralSettingsPage } from "./GeneralSettingsPage";

const client = vi.hoisted(() => ({ GET: vi.fn(), PUT: vi.fn() }));
const auth = vi.hoisted(() => ({
  user: { companyId: "c1" },
  hasPermission: (() => true) as (permission: string) => boolean,
}));

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: client,
}));
vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/shared/history/HistoryPanel", () => ({ HistoryPanel: () => <p>Riwayat</p> }));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const DEFAULTS = {
  blockReceiptNearExpiry: false,
  receiptMinExpiryMonths: 3,
  blockSaleNearExpiry: false,
  saleMinExpiryMonths: 3,
};
const RECEIPT = "Cegah penerimaan stok hampir/sudah kadaluarsa";

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GeneralSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("GeneralSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.hasPermission = () => true;
    client.GET.mockResolvedValue(ok(DEFAULTS));
    client.PUT.mockImplementation((_path: string, { body }: { body: unknown }) => Promise.resolve(ok(body)));
  });

  it("starts with both blocks off and saves the checked one with its months", async () => {
    const user = userEvent.setup();
    renderPage();
    const block = await screen.findByRole("checkbox", { name: RECEIPT });
    expect(block).not.toBeChecked();

    await user.click(block);
    const months = screen.getByLabelText("Minimal jarak ED");
    await user.clear(months);
    await user.type(months, "12");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(client.PUT).toHaveBeenCalledWith("/api/v1/ms/general-settings", {
        body: { ...DEFAULTS, blockReceiptNearExpiry: true, receiptMinExpiryMonths: 12 },
      }),
    );
    expect(await screen.findByText("Pengaturan disimpan.")).toBeInTheDocument();
  });

  it("refuses months outside 0 to 120 without calling the server", async () => {
    const user = userEvent.setup();
    renderPage();
    const months = await screen.findByLabelText("Minimal peringatan jarak ED");
    await user.clear(months);
    await user.type(months, "121");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Isi angka 0 sampai 120.")).toBeInTheDocument();
    expect(client.PUT).not.toHaveBeenCalled();
  });

  it("shows values only without the write permission", async () => {
    auth.hasPermission = () => false;
    renderPage();
    expect(await screen.findByText(RECEIPT)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });
});
