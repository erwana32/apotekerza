import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { RackListPage } from "./RackListPage";

const hasPermission = vi.hoisted(() => vi.fn((permission: string) => permission === "ms.rack.write"));
const useList = vi.hoisted(() => vi.fn());
const createCall = vi.hoisted(() => vi.fn());
const updateCall = vi.hoisted(() => vi.fn());

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: (props: { entity: string }) => <div data-testid="history">{props.entity}</div>,
}));
vi.mock("../hooks/useRacks", () => ({
  useRackList: useList,
  useCreateRack: () => ({ mutateAsync: createCall }),
  useUpdateRack: () => ({ mutateAsync: updateCall }),
}));

const entry = {
  id: "01a230ac-0000-7000-8000-0000000000d1",
  name: "Rak A1",
  isActive: true,
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <RackListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockImplementation((permission: string) => permission === "ms.rack.write");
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
  createCall.mockImplementation(async (body: { name: string }) => ({ ...entry, name: body.name }));
});

describe("RackListPage", () => {
  it("is titled Rak and creates in the shared dialog without a kepala gudang field", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole("heading", { name: "Rak" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Rak baru" }));
    expect(screen.getByRole("dialog", { name: "Rak baru" })).toBeInTheDocument();
    expect(screen.getByText("Pastikan rak ini belum terdaftar.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Kepala gudang/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nama/), "Rak B2");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(createCall).toHaveBeenCalledWith({ name: "Rak B2" }));
    expect(await screen.findByText("Rak Rak B2 disimpan.")).toBeInTheDocument();
  });

  it("shows the taken-name error (RACK_NAME_TAKEN) under the name", async () => {
    const user = userEvent.setup();
    createCall.mockRejectedValue(new ApiError("RACK_NAME_TAKEN", 409));
    renderPage();

    await user.click(screen.getByRole("button", { name: "Rak baru" }));
    await user.type(screen.getByLabelText(/Nama/), "Rak A1");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama rak sudah terdaftar. Pakai nama lain.")).toBeInTheDocument();
  });

  it("shows the history of its own audit entity when an entry is edited", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ubah Rak A1" }));
    expect(screen.getByTestId("history")).toHaveTextContent("rack");
  });

  it("is read-only for a user who only holds ms.rack.read", async () => {
    const user = userEvent.setup();
    hasPermission.mockImplementation((permission: string) => permission === "ms.rack.read");
    renderPage();

    expect(screen.queryByRole("button", { name: "Rak baru" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Lihat Rak A1" }));
    expect(screen.getByRole("dialog", { name: "Detail rak" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });
});
