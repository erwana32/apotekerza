import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { QuickAddButton } from "./QuickAddButton";

describe("QuickAddButton", () => {
  it("is an icon button named by the whole action, and calls back when pressed", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<QuickAddButton noun="satuan" onClick={onClick} />);

    const button = screen.getByRole("button", { name: "Tambah satuan baru" });
    expect(button).toHaveAttribute("type", "button");
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("explains itself in a tooltip on keyboard focus", async () => {
    const user = userEvent.setup();
    render(<QuickAddButton noun="kategori" onClick={vi.fn()} />);

    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Tambah kategori baru");
  });

  it("can be disabled, for a form that is busy", () => {
    render(<QuickAddButton noun="kategori" onClick={vi.fn()} disabled />);
    expect(screen.getByRole("button", { name: "Tambah kategori baru" })).toBeDisabled();
  });
});
