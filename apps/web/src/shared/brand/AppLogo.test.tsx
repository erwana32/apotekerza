import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AppLogo } from "./AppLogo";

describe("AppLogo", () => {
  it("renders the copied brand mark with the company accessible name", () => {
    render(<AppLogo />);

    // The accessible name is the app's, not the SVG's own <title>
    // (docs/branding.md, "Open items").
    const logo = screen.getByRole("img", { name: "Apotek Erza" });
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute("src", "/brand/logo.svg");
  });

  it("keeps the mark square whatever the size", () => {
    render(<AppLogo size={64} />);

    const logo = screen.getByRole("img", { name: "Apotek Erza" });
    expect(logo).toHaveAttribute("width", "64");
    expect(logo).toHaveAttribute("height", "64");
  });
});
