import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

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
