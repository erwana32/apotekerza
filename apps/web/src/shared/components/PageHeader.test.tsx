import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { PageHeader } from "./PageHeader";
import { PageLoading } from "./PageLoading";

describe("PageHeader", () => {
  it("shows the title, description, meta line, and way back, and names the tab", () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="Parasetamol"
          description="SKU OB-1"
          meta={<p>Dibuat kemarin</p>}
          back={{ to: "/masterdata/products", label: "Produk" }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Parasetamol" })).toBeInTheDocument();
    expect(screen.getByText("Dibuat kemarin")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kembali ke Produk" })).toHaveAttribute("href", "/masterdata/products");
    expect(document.title).toBe("Parasetamol · Apotek Erza");
  });
});

describe("PageLoading", () => {
  it("keeps the header and the way back while the data loads", () => {
    render(
      <MemoryRouter>
        <PageLoading title="Produk" back={{ to: "/masterdata/products", label: "Produk" }} label="Memuat produk…" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Produk" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Memuat produk…");
  });
});
