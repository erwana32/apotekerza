import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { MasterDialog, type MasterEntry } from "./MasterDialog";

vi.mock("@/shared/history/HistoryPanel", () => ({
  HistoryPanel: (props: { entity: string; entityId: string; limit?: number }) => (
    <div data-testid="history">{`${props.entity}|${props.entityId}|${props.limit}`}</div>
  ),
}));

const entry: MasterEntry = {
  id: "01a230ac-0000-7000-8000-0000000000c1",
  name: "Obat Bebas",
  isActive: true,
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-02T10:30:00Z",
  createdBy: { displayName: "Administrator" },
};

type Setup = {
  entry?: MasterEntry;
  readOnly?: boolean;
  save?: (values: { name: string; isActive: boolean }, entry: MasterEntry | undefined) => Promise<MasterEntry>;
};

function setup({ entry: given, readOnly, save }: Setup = {}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  const saveFn = vi.fn(
    save ?? (async (values: { name: string; isActive: boolean }) => ({ ...entry, ...values })),
  );
  render(
    <MasterDialog<MasterEntry>
      open
      onClose={onClose}
      noun="kategori produk"
      hintNoun="kategori"
      nameTakenCode="PRODUCT_CATEGORY_NAME_TAKEN"
      historyEntity="product_category"
      entry={given}
      readOnly={readOnly}
      save={saveFn}
      onSaved={onSaved}
    />,
  );
  return { onClose, onSaved, saveFn };
}

describe("MasterDialog create", () => {
  it("has one required field with the hint, no active switch, and no history", () => {
    setup();

    expect(screen.getByRole("dialog", { name: "Kategori produk baru" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama/)).toBeInTheDocument();
    expect(screen.getByText("Pastikan kategori ini belum terdaftar.")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByTestId("history")).not.toBeInTheDocument();
  });

  it("saves the trimmed name, reports the new entry, and closes", async () => {
    const user = userEvent.setup();
    const { saveFn, onSaved, onClose } = setup();

    await user.type(screen.getByLabelText(/Nama/), "  Flu & Batuk  ");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(saveFn).toHaveBeenCalledWith({ name: "Flu & Batuk", isActive: true }, undefined);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "Flu & Batuk" }), true);
  });

  it("refuses a blank name and a name over 60 characters without calling the API", async () => {
    const user = userEvent.setup();
    const { saveFn, onClose } = setup();

    await user.type(screen.getByLabelText(/Nama/), "   ");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Nama wajib diisi.")).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/Nama/));
    await user.type(screen.getByLabelText(/Nama/), "a".repeat(61));
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Nama paling banyak 60 karakter.")).toBeInTheDocument();

    expect(saveFn).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows a taken name under the field, keeps the dialog open, and marks the field invalid", async () => {
    const user = userEvent.setup();
    const { onClose, onSaved } = setup({
      save: async () => {
        throw new ApiError("PRODUCT_CATEGORY_NAME_TAKEN", 409);
      },
    });

    await user.type(screen.getByLabelText(/Nama/), "Obat Bebas");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama kategori sudah terdaftar. Pakai nama lain.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama/)).toBeInvalid();
    // The field keeps what was typed, so the user only edits it.
    expect(screen.getByLabelText(/Nama/)).toHaveValue("Obat Bebas");
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("shows any other failure as an alert in the dialog, in Indonesian", async () => {
    const user = userEvent.setup();
    setup({
      save: async () => {
        throw new ApiError("PERMISSION_DENIED", 403);
      },
    });

    await user.type(screen.getByLabelText(/Nama/), "Vitamin");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/izin|akses/i);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("ignores Escape while it is saving, then closes when the save is done", async () => {
    const user = userEvent.setup();
    let finish: (value: MasterEntry) => void = () => undefined;
    const { onClose } = setup({ save: () => new Promise<MasterEntry>((resolve) => (finish = resolve)) });

    await user.type(screen.getByLabelText(/Nama/), "Vitamin");
    await user.click(screen.getByRole("button", { name: /Simpan|Menyimpan/ }));
    expect(await screen.findByRole("button", { name: /Menyimpan/ })).toHaveAttribute("aria-busy", "true");

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();

    finish({ ...entry, name: "Vitamin" });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("closes with Batal without saving", async () => {
    const user = userEvent.setup();
    const { onClose, saveFn } = setup();

    await user.type(screen.getByLabelText(/Nama/), "Setengah jadi");
    await user.click(screen.getByRole("button", { name: "Batal" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(saveFn).not.toHaveBeenCalled();
  });
});

describe("MasterDialog edit", () => {
  it("starts from the entry, with the active switch and the latest 5 history entries", () => {
    setup({ entry });

    expect(screen.getByRole("dialog", { name: "Ubah kategori produk" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama/)).toHaveValue("Obat Bebas");
    expect(screen.getByRole("switch", { name: "Aktif" })).toBeChecked();
    expect(screen.getByTestId("history")).toHaveTextContent(`product_category|${entry.id}|5`);
  });

  it("saves a rename and a deactivation against the entry", async () => {
    const user = userEvent.setup();
    const { saveFn, onSaved } = setup({ entry });

    await user.clear(screen.getByLabelText(/Nama/));
    await user.type(screen.getByLabelText(/Nama/), "Obat Bebas Plus");
    await user.click(screen.getByRole("switch", { name: "Aktif" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(saveFn).toHaveBeenCalledWith({ name: "Obat Bebas Plus", isActive: false }, entry);
    expect(onSaved).toHaveBeenCalledWith(expect.anything(), false);
  });
});

describe("MasterDialog read-only", () => {
  it("shows the entry as values with only Tutup, no field and no save", async () => {
    const user = userEvent.setup();
    const { onClose, saveFn } = setup({ entry, readOnly: true });

    expect(screen.getByRole("dialog", { name: "Detail kategori produk" })).toBeInTheDocument();
    expect(screen.getByText("Obat Bebas")).toBeInTheDocument();
    expect(screen.getByText("Aktif")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();
    expect(screen.getByText("Sistem")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
    expect(screen.getByTestId("history")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tutup" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(saveFn).not.toHaveBeenCalled();
  });
});
