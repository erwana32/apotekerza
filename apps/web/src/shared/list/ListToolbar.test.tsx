import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { ListToolbar } from "./ListToolbar";

function Harness({ onExport = vi.fn() }: { onExport?: () => void }) {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  return (
    <MemoryRouter>
      <ListToolbar
        search={{ value: search, onChange: setSearch, label: "Cari data", placeholder: "Nama" }}
        searchAction={<button type="button">Atur</button>}
        filter={{
          onReset: () => setStatus(""),
          active: status ? [{ key: "status", label: `Status: ${status}`, onRemove: () => setStatus("") }] : [],
          fields: (
            <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Semua</option>
              <option value="Aktif">Aktif</option>
            </select>
          ),
        }}
        onExportCsv={onExport}
      />
    </MemoryRouter>
  );
}

describe("ListToolbar", () => {
  it("has the search box with its settings inside, a Filter button, and the actions in one row", () => {
    render(<Harness />);
    expect(screen.getByRole("textbox", { name: "Cari data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Atur" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ekspor CSV" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Filter yang aktif" })).not.toBeInTheDocument();
  });

  it("opens the filter dialog, applies a change at once, and shows the count and a chip", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const dialog = screen.getByRole("dialog", { name: "Filter data" });
    expect(within(dialog).getByRole("button", { name: "Reset filter" })).toBeDisabled();

    await user.selectOptions(within(dialog).getByLabelText("Status"), "Aktif");
    expect(within(dialog).getByRole("button", { name: "Reset filter" })).toBeEnabled();
    await user.click(within(dialog).getByRole("button", { name: "Selesai" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filter, 1 aktif" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hapus filter Status: Aktif" })).toBeInTheDocument();
  });

  it("removes a filter from its chip and resets from the dialog", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "Aktif");
    await user.click(screen.getByRole("button", { name: "Selesai" }));
    await user.click(screen.getByRole("button", { name: "Hapus filter Status: Aktif" }));
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Filter yang aktif" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Status"), "Aktif");
    await user.click(screen.getByRole("button", { name: "Reset filter" }));
    expect(screen.getByLabelText("Status")).toHaveValue("");
  });
});
