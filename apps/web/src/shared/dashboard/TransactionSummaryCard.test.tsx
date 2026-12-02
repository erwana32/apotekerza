import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TransactionSummaryCard } from "./TransactionSummaryCard";

const TestIcon = () => <svg data-testid="icon" />;

describe("TransactionSummaryCard", () => {
  it("renders label, value, icon, and period", () => {
    render(
      <TransactionSummaryCard label="Penjualan tunai" value="Rp 8.500.000" icon={TestIcon} period="Bulan ini" />,
    );
    expect(screen.getByText("Penjualan tunai")).toBeInTheDocument();
    expect(screen.getByText("Rp 8.500.000")).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    expect(screen.getByText("Bulan ini")).toBeInTheDocument();
  });

  it("omits period when not provided", () => {
    render(<TransactionSummaryCard label="X" value="Y" icon={TestIcon} />);
    expect(screen.queryByText("Bulan ini")).not.toBeInTheDocument();
  });

  it("applies the summary card tokens: rounded-2xl, border-line, gradient top border, icon circle", () => {
    render(<TransactionSummaryCard label="X" value="Y" icon={TestIcon} />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("rounded-2xl", "border-line");
    expect(card).toHaveClass("before:bg-gradient-to-r", "before:from-brand-blue-dark", "before:via-brand-pink-dark", "before:to-brand-green-dark");
    const iconWrapper = screen.getByTestId("icon").parentElement;
    expect(iconWrapper).toHaveClass("rounded-full", "bg-brand-blue-tint", "text-brand-blue-dark");
  });
});