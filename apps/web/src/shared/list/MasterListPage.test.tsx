import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { downloadCsv } from "@/shared/csv";
import type { MasterEntry } from "@/shared/components/MasterDialog";

import { MasterListPage, type MasterCopy, type MasterListQuery } from "./MasterListPage";

const hasPermission = vi.hoisted(() => vi.fn((permission: string) => permission === "ms.category.write"));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));
vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));
vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: () => <div data-testid="history" />,
}));

const copy: MasterCopy = {
  title: "Kategori produk",
  noun: "kategori produk",
  hintNoun: "kategori",
  createLabel: "Kategori produk baru",
  writePermission: "ms.category.write",
  historyEntity: "product_category",
  nameTakenCode: "PRODUCT_CATEGORY_NAME_TAKEN",
  csvFile: "kategori-produk.csv",
};

const flu: MasterEntry = {
  id: "01a230ac-0000-7000-8000-0000000000c1",
  name: "Flu & Batuk",
  isActive: true,
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
  createdBy: { displayName: "Administrator" },
  updatedBy: { displayName: "Administrator" },
};
const old: MasterEntry = {
  id: "01a230ac-0000-7000-8000-0000000000c2",
  name: "Obat Lama",
  isActive: false,
  createdAt: "2026-12-02T09:00:00Z",
  updatedAt: "2026-12-02T09:00:00Z",
};

const useList = vi.hoisted(() => vi.fn());
const createCall = vi.hoisted(() => vi.fn());
const updateCall = vi.hoisted(() => vi.fn());

function listOf(items: MasterEntry[], extra: Partial<MasterListQuery<MasterEntry>> = {}): MasterListQuery<MasterEntry> {
  return {
    data: { pages: [{ items }] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    ...extra,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <MasterListPage<MasterEntry>
        copy={copy}
        useList={useList}
        useCreate={() => ({ mutateAsync: createCall })}
        useUpdate={() => ({ mutateAsync: updateCall })}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockImplementation((permission: string) => permission === "ms.category.write");
  useList.mockReturnValue(listOf([flu, old]));
  createCall.mockImplementation(async (body: { name: string }) => ({ ...flu, id: "new", name: body.name }));
  updateCall.mockImplementation(async (variables: { id: string; body: { name: string } }) => ({
    ...flu,
    name: variables.body.name,
  }));
});

describe("MasterListPage list", () => {
  it("shows the rows with their number, status, and actors, and a row action per row", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Kategori produk" })).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByText("1")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Flu & Batuk")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Aktif")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Nonaktif")).toBeInTheDocument();
    // An entry with no actor was written by the system.
    expect(within(rows[2]).getAllByText("Sistem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Ubah Flu & Batuk" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ubah Obat Lama" })).toBeInTheDocument();
  });

  it("asks the server for the search text and the status, and goes back to all rows", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(useList).toHaveBeenLastCalledWith({ search: "", isActive: undefined });

    await user.type(screen.getByLabelText("Cari kategori produk"), "flu");
    expect(useList).toHaveBeenLastCalledWith({ search: "flu", isActive: undefined });

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "inactive");
    expect(useList).toHaveBeenLastCalledWith({ search: "flu", isActive: false });
    await user.selectOptions(screen.getByLabelText("Status"), "active");
    expect(useList).toHaveBeenLastCalledWith({ search: "flu", isActive: true });
  });

  it("says how to create the first entry when the master is empty, with the create button twice", () => {
    useList.mockReturnValue(listOf([]));
    renderPage();

    expect(screen.getByText("Belum ada kategori produk.")).toBeInTheDocument();
    expect(screen.getByText("Tambahkan kategori produk pertama untuk mulai.")).toBeInTheDocument();
    // One primary in the header and one secondary in the empty state.
    expect(screen.getAllByRole("button", { name: "Kategori produk baru" })).toHaveLength(2);
  });

  it("says nothing matched, and offers to clear the search, when a filter leaves no rows", async () => {
    const user = userEvent.setup();
    renderPage();
    useList.mockReturnValue(listOf([]));
    await user.type(screen.getByLabelText("Cari kategori produk"), "zzz");

    expect(await screen.findByText("Tidak ada kategori produk yang cocok.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hapus pencarian dan filter" }));
    expect(screen.getByLabelText("Cari kategori produk")).toHaveValue("");
  });

  it("shows a spinner while loading and a retryable error when the load fails", async () => {
    const user = userEvent.setup();
    useList.mockReturnValue(listOf([], { data: undefined, isLoading: true }));
    const { unmount } = renderPage();
    expect(screen.getByText(/Memuat kategori produk/)).toBeInTheDocument();
    unmount();

    const refetch = vi.fn();
    useList.mockReturnValue(
      listOf([], { data: undefined, isError: true, error: new ApiError("NETWORK_ERROR", 0), refetch }),
    );
    renderPage();
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("exports the loaded rows in the agreed columns", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    const [filename, header, rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("kategori-produk.csv");
    expect(header).toEqual(["Nama", "Status", "Dibuat oleh", "Diubah oleh"]);
    expect(rows).toEqual([
      ["Flu & Batuk", "Aktif", "Administrator", "Administrator"],
      ["Obat Lama", "Nonaktif", "Sistem", "Sistem"],
    ]);
  });
});

describe("MasterListPage dialog", () => {
  it("creates an entry in the dialog and tells the user once that it was saved", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getAllByRole("button", { name: "Kategori produk baru" })[0]);
    expect(screen.getByRole("dialog", { name: "Kategori produk baru" })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Nama/), "Vitamin");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(createCall).toHaveBeenCalledWith({ name: "Vitamin" });
    expect(screen.getByText("Kategori produk Vitamin disimpan.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tutup" }));
    expect(screen.queryByText("Kategori produk Vitamin disimpan.")).not.toBeInTheDocument();
  });

  it("edits a row in the dialog: renames and deactivates in one update", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ubah Flu & Batuk" }));
    expect(screen.getByLabelText(/Nama/)).toHaveValue("Flu & Batuk");
    await user.clear(screen.getByLabelText(/Nama/));
    await user.type(screen.getByLabelText(/Nama/), "Flu dan Batuk");
    await user.click(screen.getByRole("switch", { name: "Aktif" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(updateCall).toHaveBeenCalledTimes(1));
    expect(updateCall).toHaveBeenCalledWith({ id: flu.id, body: { name: "Flu dan Batuk", isActive: false } });
    expect(await screen.findByText("Kategori produk Flu dan Batuk disimpan.")).toBeInTheDocument();
  });

  it("keeps the dialog open with the error under the name when the name is taken", async () => {
    const user = userEvent.setup();
    createCall.mockRejectedValue(new ApiError("PRODUCT_CATEGORY_NAME_TAKEN", 409));
    renderPage();

    await user.click(screen.getAllByRole("button", { name: "Kategori produk baru" })[0]);
    await user.type(screen.getByLabelText(/Nama/), "Flu & Batuk");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama kategori sudah terdaftar. Pakai nama lain.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByText(/disimpan\./)).not.toBeInTheDocument();
  });
});

describe("MasterListPage without the write permission", () => {
  beforeEach(() => {
    hasPermission.mockImplementation((permission: string) => permission === "ms.category.read");
  });

  it("has no create button and no Ubah, and every row says Lihat", () => {
    renderPage();

    expect(screen.queryByRole("button", { name: "Kategori produk baru" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ubah/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lihat Flu & Batuk" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lihat Obat Lama" })).toBeInTheDocument();
  });

  it("opens the entry as values and closes with Tutup, never as a disabled form", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Lihat Flu & Batuk" }));
    const dialog = screen.getByRole("dialog", { name: "Detail kategori produk" });
    expect(within(dialog).getByText("Flu & Batuk")).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(createCall).not.toHaveBeenCalled();
    expect(updateCall).not.toHaveBeenCalled();
  });

  it("explains an empty list without offering a create button", () => {
    useList.mockReturnValue(listOf([]));
    renderPage();

    expect(screen.getByText("Belum ada kategori produk.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kategori produk baru" })).not.toBeInTheDocument();
  });
});
