import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ListEmpty } from "./ListEmpty";

describe("ListEmpty", () => {
  it("says nothing matched and clears the filter when a filter is active", async () => {
    const onReset = vi.fn();
    render(<ListEmpty noun="produk" hasFilter onReset={onReset} create={<a href="/baru">Produk baru</a>} />);

    expect(screen.getByText("Tidak ada produk yang cocok.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Produk baru" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hapus pencarian dan filter" }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("says there are no records yet and offers to add one when no filter is active", () => {
    render(<ListEmpty noun="grup akses" hasFilter={false} onReset={() => undefined} create={<a href="/baru">Grup baru</a>} />);

    expect(screen.getByText("Belum ada grup akses.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Grup baru" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hapus pencarian dan filter" })).not.toBeInTheDocument();
  });
});
