import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  it("describes its element, appears on keyboard focus, and goes away with Escape", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Ciutkan menu">
        <button aria-label="Menu">M</button>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Menu" });
    const tip = screen.getByText("Ciutkan menu");
    expect(tip).toHaveAttribute("role", "tooltip");
    expect(button).toHaveAccessibleDescription("Ciutkan menu");
    expect(tip).not.toBeVisible();

    await user.tab();
    expect(button).toHaveFocus();
    expect(tip).toBeVisible();

    await user.keyboard("{Escape}");
    expect(tip).not.toBeVisible();
  });

  it("appears on hover and hides on leave", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Hapus satuan">
        <button aria-label="Hapus">x</button>
      </Tooltip>,
    );
    const tip = screen.getByText("Hapus satuan");
    await user.hover(screen.getByRole("button", { name: "Hapus" }));
    expect(tip).toBeVisible();
    await user.unhover(screen.getByRole("button", { name: "Hapus" }));
    expect(tip).not.toBeVisible();
  });

  it("can line up with the start of its element, so a bubble at the left edge stays out from under the sidebar", () => {
    render(
      <Tooltip content="Perkecil sidebar" align="start">
        <button aria-label="Menu">M</button>
      </Tooltip>,
    );
    const tip = screen.getByText("Perkecil sidebar", { selector: "[role=tooltip]" });
    expect(tip).toHaveClass("left-0");
    expect(tip).not.toHaveClass("-translate-x-1/2");
  });
});
