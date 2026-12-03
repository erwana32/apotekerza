import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { UserListPage } from "./UserListPage";

const useUserList = vi.hoisted(() => vi.fn());
const useAccessGroupOptions = vi.hoisted(() => vi.fn());
const fetchNextPage = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useUsers", () => ({ useUserList }));

vi.mock("@/features/identity/accessGroups/hooks/useAccessGroups", () => ({
  useAccessGroupOptions,
}));

vi.mock("@/shared/auth/AuthProvider", () => ({
  useAuth: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@/shared/csv", () => ({
  downloadCsv: vi.fn(),
}));

const users = [
  {
    id: "01a230ac-0000-7000-8000-000000000001",
    companyId: "01a230ac-0000-7000-8000-0000000000c1",
    username: "kasir.satu",
    displayName: "Kasir Satu",
    isActive: true,
    groupIds: ["01a230ac-0000-7000-8000-0000000000g1"],
    createdAt: "2026-11-30T09:00:00Z",
    updatedAt: "2026-11-30T08:00:00Z",
  },
  {
    id: "01a230ac-0000-7000-8000-000000000002",
    companyId: "01a230ac-0000-7000-8000-0000000000c1",
    username: "kasir.dua",
    displayName: "Kasir Dua",
    isActive: false,
    groupIds: [],
    createdAt: "2026-11-30T09:00:00Z",
    updatedAt: "2026-11-30T08:00:00Z",
  },
];

function mockLists() {
  useUserList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: users }] },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage,
  });
  useAccessGroupOptions.mockReturnValue({
    data: [{ id: "01a230ac-0000-7000-8000-0000000000g1", name: "Kasir" }],
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <UserListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockLists();
});

describe("UserListPage", () => {
  it("filters the loaded rows by status in the browser", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText("kasir.satu")).toBeInTheDocument();
    expect(screen.getByText("kasir.dua")).toBeInTheDocument();
    expect(screen.getByText("Kasir")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "inactive");
    await user.click(screen.getByRole("button", { name: "Selesai" }));

    expect(screen.queryByText("kasir.satu")).not.toBeInTheDocument();
    expect(screen.getByText("kasir.dua")).toBeInTheDocument();
  });

  it("numbers the shown rows from 1, and renumbers after a filter", async () => {
    const user = userEvent.setup();
    renderPage();

    const numbers = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.querySelector("td")?.textContent);
    expect(screen.getByRole("columnheader", { name: "No." })).toBeInTheDocument();
    expect(numbers()).toEqual(["1", "2"]);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "inactive");
    await user.click(screen.getByRole("button", { name: "Selesai" }));
    expect(numbers()).toEqual(["1"]);
  });

  it("exports the loaded rows as CSV", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    expect(downloadCsv).toHaveBeenCalledTimes(1);
    const [filename, header, rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("pengguna.csv");
    expect(header).toEqual([
      "Nama pengguna",
      "Nama tampilan",
      "Grup",
      "Status",
      "Diperbarui",
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("kasir.satu");
    expect(rows[0]).toContain("Kasir");
    expect(rows[1]).toContain("kasir.dua");
    expect(rows[1]).toContain("Nonaktif");
  });
});
