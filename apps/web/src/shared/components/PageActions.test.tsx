import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CreateAction } from "./CreateAction";
import { EditAction } from "./EditAction";
import { PageHeader } from "./PageHeader";
import { ViewAction } from "./ViewAction";

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("page and row actions", () => {
  it("CreateAction is a link to the create form, named by its label", () => {
    inRouter(<CreateAction to="/kontak/baru" label="Kontak baru" />);
    expect(screen.getByRole("link", { name: "Kontak baru" })).toHaveAttribute("href", "/kontak/baru");
  });

  it("EditAction and ViewAction name the record for screen readers but show only the verb", () => {
    inRouter(
      <>
        <EditAction compact to="/a/1/edit" subject="Kasir" />
        <ViewAction to="/a/2" subject="Administrator" />
      </>,
    );
    expect(screen.getByRole("link", { name: "Ubah Kasir" })).toHaveTextContent("Ubah");
    expect(screen.getByRole("link", { name: "Lihat Administrator" })).toHaveTextContent("Lihat");
  });

  it("EditAction without a subject is simply Ubah", () => {
    inRouter(<EditAction to="/a/1/edit" />);
    expect(screen.getByRole("link", { name: "Ubah" })).toHaveAttribute("href", "/a/1/edit");
  });

  it("opens a dialog instead of navigating when given onClick: a button with the same names and looks", async () => {
    const user = userEvent.setup();
    const create = vi.fn();
    const edit = vi.fn();
    const view = vi.fn();
    inRouter(
      <>
        <CreateAction onClick={create} label="Satuan baru" />
        <EditAction compact onClick={edit} subject="Strip" />
        <ViewAction onClick={view} subject="Box" />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Satuan baru" }));
    await user.click(screen.getByRole("button", { name: "Ubah Strip" }));
    await user.click(screen.getByRole("button", { name: "Lihat Box" }));

    expect([create, edit, view].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ubah Strip" })).toHaveTextContent("Ubah");
    expect(screen.getByRole("button", { name: "Lihat Box" })).toHaveTextContent("Lihat");
  });

  it("PageHeader shows the back arrow before the title only when asked", () => {
    const { rerender } = inRouter(<PageHeader title="Kontak baru" />);
    expect(screen.queryByRole("link", { name: "Kembali ke Kontak" })).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <PageHeader title="Kontak baru" back={{ to: "/masterdata/contacts", label: "Kontak" }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Kembali ke Kontak" })).toHaveAttribute("href", "/masterdata/contacts");
  });
});
