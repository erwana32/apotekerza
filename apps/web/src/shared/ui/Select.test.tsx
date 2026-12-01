import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Select } from "./Select";

describe("Select", () => {
  it("keeps a native combobox and draws its own chevron outside the control", () => {
    const { container } = render(
      <Select aria-label="Status" className="mt-1" defaultValue="all">
        <option value="all">Semua</option>
        <option value="active">Aktif</option>
      </Select>,
    );

    const select = screen.getByRole("combobox", { name: "Status" });
    // The platform arrow is hidden so the shared chevron replaces it.
    expect(select).toHaveClass("appearance-none", "pr-9");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    // The margin styles the wrapper, and the control still fills it.
    expect(container.firstElementChild).toHaveClass("relative", "mt-1");
  });
});
