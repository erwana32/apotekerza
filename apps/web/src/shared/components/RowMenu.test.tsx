import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { RowMenu } from "./RowMenu";

const items = () => [
  { label: "Riwayat", onSelect: vi.fn() },
  { label: "Nonaktifkan", onSelect: vi.fn(), variant: "danger-ghost" as const },
];

function renderMenu(menuItems = items()) {
  render(<RowMenu label="Opsi untuk Paracetamol 500 mg" items={menuItems} />);
  return menuItems;
}

describe("RowMenu", () => {
  it("renders nothing when the user has no row action", () => {
    renderMenu([]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("names the button after the record and opens its actions on click", async () => {
    const user = userEvent.setup();
    renderMenu();

    const button = screen.getByRole("button", { name: "Opsi untuk Paracetamol 500 mg" });
    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Opsi untuk Paracetamol 500 mg" });
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Riwayat",
      "Nonaktifkan",
    ]);
  });

  it("runs the chosen action and closes the menu", async () => {
    const user = userEvent.setup();
    const menuItems = renderMenu();

    await user.click(screen.getByRole("button", { name: "Opsi untuk Paracetamol 500 mg" }));
    await user.click(screen.getByRole("menuitem", { name: "Riwayat" }));

    expect(menuItems[0].onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on Escape and puts focus back on the button", async () => {
    const user = userEvent.setup();
    renderMenu();
    const button = screen.getByRole("button", { name: "Opsi untuk Paracetamol 500 mg" });

    await user.click(button);
    expect(screen.getByRole("menuitem", { name: "Riwayat" })).toHaveFocus();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("moves between actions with the arrow keys", async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole("button", { name: "Opsi untuk Paracetamol 500 mg" }));

    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Nonaktifkan" })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Riwayat" })).toHaveFocus();
  });

  it("closes when the pointer goes down outside it, or on Tab", async () => {
    const user = userEvent.setup();
    renderMenu();
    const button = screen.getByRole("button", { name: "Opsi untuk Paracetamol 500 mg" });
    await user.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(button);
    await user.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
