import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MiniCard } from "./MiniCard";

const TestIcon = () => <svg data-testid="icon" />;

describe("MiniCard", () => {
  it("renders label, value, and icon", () => {
    render(<MiniCard label="Pesanan beli" value="7" icon={TestIcon} />);
    expect(screen.getByText("Pesanan beli")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("applies blue accent by default", () => {
    render(<MiniCard label="X" value="Y" icon={TestIcon} />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("before:bg-brand-blue-dark");
  });

  it("applies pink accent when requested", () => {
    render(<MiniCard label="X" value="Y" icon={TestIcon} accent="pink" />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("before:bg-brand-pink-dark");
  });

  it("applies green accent when requested", () => {
    render(<MiniCard label="X" value="Y" icon={TestIcon} accent="green" />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("before:bg-brand-green-dark");
  });

  it("applies the mini card tokens: rounded-2xl, border-line, shadow-sm", () => {
    render(<MiniCard label="X" value="Y" icon={TestIcon} />);
    const card = screen.getByRole("article");
    expect(card).toHaveClass("rounded-2xl", "border-line", "shadow-sm");
  });
});