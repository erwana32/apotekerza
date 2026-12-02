import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GrowthCard } from "./GrowthCard";

describe("GrowthCard", () => {
  it("renders label and value", () => {
    render(<GrowthCard label="Penjualan" value="Rp 1.250.000" />);
    expect(screen.getByText("Penjualan")).toBeInTheDocument();
    expect(screen.getByText("Rp 1.250.000")).toBeInTheDocument();
  });

  it("shows an up trend chip with label", () => {
    render(<GrowthCard label="Penjualan" value="Rp 1.250.000" trend="up" trendLabel="+12%" />);
    const chip = screen.getByTestId("trend-chip");
    expect(chip).toHaveClass("bg-brand-green-tint", "text-brand-green-dark");
    expect(chip).toHaveTextContent("▲+12%");
  });

  it("shows a down trend chip", () => {
    render(<GrowthCard label="Retur" value="Rp 50.000" trend="down" trendLabel="-3%" />);
    const chip = screen.getByTestId("trend-chip");
    expect(chip).toHaveClass("bg-brand-pink-tint", "text-brand-pink-dark");
    expect(chip).toHaveTextContent("▼-3%");
  });

  it("omits the chip when trend is neutral", () => {
    render(<GrowthCard label="Penjualan" value="Rp 1.250.000" trend="neutral" />);
    expect(screen.queryByText("▲")).not.toBeInTheDocument();
    expect(screen.queryByText("▼")).not.toBeInTheDocument();
  });

  it("omits the chip when trend is not provided", () => {
    render(<GrowthCard label="Penjualan" value="Rp 1.250.000" />);
    expect(screen.queryByText("▲")).not.toBeInTheDocument();
    expect(screen.queryByText("▼")).not.toBeInTheDocument();
  });

  it("applies the card tokens: rounded-2xl, border-line, shadow-sm", () => {
    render(<GrowthCard label="X" value="Y" />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("rounded-2xl", "border-line", "shadow-sm");
  });
});