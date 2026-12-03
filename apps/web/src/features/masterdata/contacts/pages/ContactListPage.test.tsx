import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { downloadCsv } from "@/shared/csv";

import { ContactListPage } from "./ContactListPage";

const useContactList = vi.hoisted(() => vi.fn());
const hasPermission = vi.hoisted(() =>
  vi.fn((permission: string) => permission === "masterdata.contact.read"),
);

vi.mock("../hooks/useContacts", () => ({ useContactList }));

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));

vi.mock("@/shared/csv", () => ({ downloadCsv: vi.fn() }));

vi.mock("@/shared/useDebouncedValue", () => ({ useDebouncedValue: (value: string) => value }));

const contacts = [
  {
    id: "01a230ac-0000-7000-8000-0000000000a1",
    name: "PBF Erza Farma",
    isSupplier: true,
    isCustomer: false,
    isPbf: true,
    isActive: true,
    phone: "021-1234567",
    email: "pbf@example.test",
    createdBy: { id: "u1", displayName: "Administrator" },
    updatedBy: { id: "u1", displayName: "Administrator" },
  },
  {
    id: "01a230ac-0000-7000-8000-0000000000a2",
    name: "Toko Sehat",
    isSupplier: false,
    isCustomer: true,
    isPbf: false,
    isActive: false,
  },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <ContactListPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  useContactList.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { pages: [{ items: contacts }], nextCursor: undefined },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
});

describe("ContactListPage", () => {
  it("sends supplier/customer filters to the server and filters PBF on loaded rows", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.getByRole("group", { name: "Peran" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("PBF"));
    expect(screen.getByText("PBF Erza Farma")).toBeInTheDocument();
    expect(screen.queryByText("Toko Sehat")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Pemasok"));
    expect(useContactList).toHaveBeenLastCalledWith({
      search: "",
      isSupplier: true,
      isCustomer: undefined,
    });
  });

  it("exports the loaded rows with their roles and actors", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Ekspor CSV" }));

    const [filename, header, rows] = vi.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe("kontak.csv");
    expect(header).toEqual([
      "Nama",
      "Peran",
      "Telepon",
      "Email",
      "Status",
      "Dibuat oleh",
      "Diubah oleh",
    ]);
    expect(rows[0]).toEqual([
      "PBF Erza Farma",
      "Pemasok, PBF",
      "021-1234567",
      "pbf@example.test",
      "Aktif",
      "Administrator",
      "Administrator",
    ]);
    expect(rows[1]).toContain("Pelanggan");
  });

  it("hides write actions without masterdata.contact.write", () => {
    hasPermission.mockImplementation((permission: string) => permission === "masterdata.contact.read");
    renderPage();

    expect(screen.queryByText("Kontak baru")).not.toBeInTheDocument();
    expect(screen.queryByText("Ubah")).not.toBeInTheDocument();
  });
});
