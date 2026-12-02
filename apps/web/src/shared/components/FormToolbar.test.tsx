import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { FormToolbar } from "./FormToolbar";

const renderBar = (props: Partial<Parameters<typeof FormToolbar>[0]> = {}) =>
  render(
    <MemoryRouter>
      <form>
        <FormToolbar {...props} />
      </form>
    </MemoryRouter>,
  );

describe("FormToolbar", () => {
  it("has Batal and Simpan, and Simpan submits the form", () => {
    renderBar({ cancelTo: "/daftar" });
    expect(screen.getByRole("link", { name: "Batal" })).toHaveAttribute("href", "/daftar");
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveAttribute("type", "submit");
  });

  it("says Belum disimpan only while there are changes and nothing is being saved", () => {
    const first = renderBar({ dirty: false });
    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
    first.unmount();

    const second = renderBar({ dirty: true });
    expect(screen.getByRole("status")).toHaveTextContent("Belum disimpan");
    second.unmount();

    renderBar({ dirty: true, pending: true });
    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Menyimpan/ })).toBeDisabled();
  });

  it("shows no buttons for a read-only record and no Batal without a target", () => {
    const first = renderBar({ editable: false });
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
    first.unmount();

    renderBar();
    expect(screen.queryByRole("link", { name: "Batal" })).not.toBeInTheDocument();
  });

  it("uses the given label for the save button", () => {
    renderBar({ submitLabel: "Simpan perubahan" });
    expect(screen.getByRole("button", { name: "Simpan perubahan" })).toBeInTheDocument();
  });
});
