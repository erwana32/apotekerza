import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { PageError } from "./PageError";

function renderError(props: Partial<Parameters<typeof PageError>[0]>) {
  return render(
    <MemoryRouter>
      <PageError title="Produk" back={{ to: "/masterdata/products", label: "Produk" }} {...props} />
    </MemoryRouter>,
  );
}

describe("PageError", () => {
  it("keeps the header and the way back, and lets the user try again after a server failure", async () => {
    const onRetry = vi.fn();
    renderError({ error: new ApiError("INTERNAL_ERROR", 500), onRetry });

    expect(screen.getByRole("heading", { name: "Produk" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kembali ke Produk" })).toHaveAttribute("href", "/masterdata/products");
    expect(screen.getByRole("alert")).toHaveTextContent("Terjadi kesalahan");
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(document.title).toBe("Produk · Apotek Erza");
  });

  it("does not offer a retry when the record does not exist", () => {
    renderError({ error: new ApiError("PRODUCT_NOT_FOUND", 404), onRetry: () => undefined });
    expect(screen.queryByRole("button", { name: "Coba lagi" })).not.toBeInTheDocument();
  });

  it("shows a given message without a retry", () => {
    renderError({ message: "Produk tidak ditemukan.", onRetry: () => undefined });
    expect(screen.getByRole("alert")).toHaveTextContent("Produk tidak ditemukan.");
    expect(screen.queryByRole("button", { name: "Coba lagi" })).not.toBeInTheDocument();
  });
});
