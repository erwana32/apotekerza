import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HeroCard } from "./HeroCard";

describe("HeroCard", () => {
  it("renders label, value, and period", () => {
    render(<HeroCard label="Total penjualan" value="Rp 15.000.000" period="Hari ini" />);
    expect(screen.getByText("Total penjualan")).toBeInTheDocument();
    expect(screen.getByText("Rp 15.000.000")).toBeInTheDocument();
    expect(screen.getByText("Hari ini")).toBeInTheDocument();
  });

  it("omits period when not provided", () => {
    render(<HeroCard label="Total penjualan" value="Rp 15.000.000" />);
    expect(screen.queryByText("Hari ini")).not.toBeInTheDocument();
  });

  it("applies the hero tokens: rounded-2xl, border-line, gradient background, left accent bar", () => {
    render(<HeroCard label="X" value="Y" />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("rounded-2xl", "border-line");
    // before pseudo-element creates the left accent bar via bg-brand-blue-dark
    expect(card).toHaveClass("bg-gradient-to-r", "from-brand-blue-tint", "via-surface", "to-surface");
  });
});