import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { WarehouseListPage } from "./WarehouseListPage";

const hasPermission = vi.hoisted(() => vi.fn((permission: string) => permission === "ms.warehouse.write"));
const useList = vi.hoisted(() => vi.fn());
const createCall = vi.hoisted(() => vi.fn());
const updateCall = vi.hoisted(() => vi.fn());

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: (props: { entity: string }) => <div data-testid="history">{props.entity}</div>,
}));
vi.mock("../hooks/useWarehouses", () => ({
  useWarehouseList: useList,
  useCreateWarehouse: () => ({ mutateAsync: createCall }),
  useUpdateWarehouse: () => ({ mutateAsync: updateCall }),
}));

const entry = {
  id: "01a230ac-0000-7000-8000-0000000000d1",
  name: "Gudang Utama",
  headName: "Budi Santoso",
  isActive: true,
  isDefault: true,
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <WarehouseListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockImplementation((permission: string) => permission === "ms.warehouse.write");
  useList.mockReturnValue({
    data: { pages: [{ items: [entry] }] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
  createCall.mockImplementation(async (body: { name: string; headName?: string }) => ({
    ...entry,
    name: body.name,
    headName: body.headName,
  }));
});

describe("WarehouseListPage", () => {
  it("is titled Gudang and creates in the shared dialog with the kepala gudang field", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole("heading", { name: "Gudang" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Gudang baru" }));
    expect(screen.getByRole("dialog", { name: "Gudang baru" })).toBeInTheDocument();
    expect(screen.getByText("Pastikan gudang ini belum terdaftar.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Kepala gudang/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nama/), "Gudang Samping");
    await user.type(screen.getByLabelText(/Kepala gudang/), "Siti Aminah");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(createCall).toHaveBeenCalledWith({ name: "Gudang Samping", headName: "Siti Aminah" }),
    );
    expect(await screen.findByText("Gudang Gudang Samping disimpan.")).toBeInTheDocument();
  });

  it("creates without a kepala gudang", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Gudang baru" }));
    await user.type(screen.getByLabelText(/Nama/), "Gudang Samping");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(createCall).toHaveBeenCalledWith({ name: "Gudang Samping" }));
  });

  it("shows the taken-name error (WAREHOUSE_NAME_TAKEN) under the name", async () => {
    const user = userEvent.setup();
    createCall.mockRejectedValue(new ApiError("WAREHOUSE_NAME_TAKEN", 409));
    renderPage();

    await user.click(screen.getByRole("button", { name: "Gudang baru" }));
    await user.type(screen.getByLabelText(/Nama/), "Gudang Utama");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama gudang sudah terdaftar. Pakai nama lain.")).toBeInTheDocument();
  });

  it("shows the history of its own audit entity when an entry is edited", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ubah Gudang Utama" }));
    expect(screen.getByTestId("history")).toHaveTextContent("warehouse");
  });

  it("shows the kepala gudang in the read-only detail view", async () => {
    const user = userEvent.setup();
    hasPermission.mockImplementation((permission: string) => permission === "ms.warehouse.read");
    renderPage();

    await user.click(screen.getByRole("button", { name: "Lihat Gudang Utama" }));
    expect(screen.getByRole("dialog", { name: "Detail gudang" })).toBeInTheDocument();
    expect(screen.getByText("Budi Santoso")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });

  it("is read-only for a user who only holds ms.warehouse.read", async () => {
    hasPermission.mockImplementation((permission: string) => permission === "ms.warehouse.read");
    renderPage();

    expect(screen.queryByRole("button", { name: "Gudang baru" })).not.toBeInTheDocument();
  });
});
