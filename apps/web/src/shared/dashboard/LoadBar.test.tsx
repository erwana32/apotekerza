import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LoadBar } from "./LoadBar";

describe("LoadBar", () => {
  it("renders a progress bar with the given value", () => {
    render(<LoadBar value={65} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "65");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("65%");
  });

  it("clamps values above 100 to 100", () => {
    render(<LoadBar value={150} />);
    const fill = screen.getByRole("progressbar").firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("100%");
  });

  it("clamps values below 0 to 0", () => {
    render(<LoadBar value={-20} />);
    const fill = screen.getByRole("progressbar").firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("0%");
  });

  it("uses the rank-one gradient when rankOne is true", () => {
    render(<LoadBar value={50} rankOne />);
    const fill = screen.getByRole("progressbar").firstElementChild;
    expect(fill).toHaveClass("from-brand-blue-dark", "to-brand-pink-dark");
  });

  it("uses the normal gradient when rankOne is false", () => {
    render(<LoadBar value={50} />);
    const fill = screen.getByRole("progressbar").firstElementChild;
    expect(fill).toHaveClass("from-brand-blue-dark", "to-brand-blue");
  });

  it("applies custom height", () => {
    render(<LoadBar value={50} height={10} />);
    const bar = screen.getByRole("progressbar");
    expect(bar.style.height).toBe("10px");
  });

  it("is 6 px tall by default", () => {
    render(<LoadBar value={50} />);
    expect(screen.getByRole("progressbar").style.height).toBe("6px");
  });

  it("applies the load bar tokens: track surface-muted, rounded-full", () => {
    render(<LoadBar value={50} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveClass("bg-surface-muted", "rounded-full");
  });
});