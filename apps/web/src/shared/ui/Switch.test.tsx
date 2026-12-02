import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Switch } from "./Switch";

describe("Switch", () => {
  it("is a switch named by its label, described by its line of explanation", async () => {
    const user = userEvent.setup();
    render(<Switch label="Dijual" description="Matikan untuk menyembunyikan dari POS." />);

    const control = screen.getByRole("switch", { name: "Dijual" });
    expect(control).toHaveAccessibleDescription("Matikan untuk menyembunyikan dari POS.");
    expect(control).not.toBeChecked();
    await user.click(control);
    expect(control).toBeChecked();
  });

  it("toggles with the space bar and cannot change while disabled", async () => {
    const user = userEvent.setup();
    const first = render(<Switch label="Aktif" />);
    screen.getByRole("switch", { name: "Aktif" }).focus();
    await user.keyboard(" ");
    expect(screen.getByRole("switch", { name: "Aktif" })).toBeChecked();
    first.unmount();

    render(<Switch label="Aktif" disabled />);
    await user.click(screen.getByRole("switch", { name: "Aktif" }));
    expect(screen.getByRole("switch", { name: "Aktif" })).not.toBeChecked();
  });
});
